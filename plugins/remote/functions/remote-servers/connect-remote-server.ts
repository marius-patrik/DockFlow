import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import {
  getActiveRemoteServer,
  setActiveRemoteServer,
} from '@dockflow/lib/remote-servers/active-endpoint';
import type {
  RemoteServerEntry,
  RemoteServerRegistry,
} from '@dockflow/lib/remote-servers/remote-server-types';
import { resolveRemoteServerEndpoints } from '@dockflow/lib/remote-servers/resolve-remote-server-endpoints';
import { handshakeRemoteServer, type RemoteServerHandshake } from './handshake-remote-server';
import { activeRemoteServer } from './remote-server-registry-ops';
import { loadRemoteServerRegistry } from './remote-server-store';
import { buildSshBootstrapPlan, type SshBootstrapPlan } from './ssh-login/build-ssh-bootstrap-plan';
import { classifySshLoginResult } from './ssh-login/classify-ssh-login-result';
import {
  completeRemoteLoginChallenge,
  type RemoteLoginChallengeResult,
} from './ssh-login/complete-remote-login-challenge';
import { decideHostKeyTrust } from './ssh-login/decide-host-key-trust';
import { knownHostKeyFingerprint, trustKnownHostKey } from './ssh-login/known-host-keys';
import { DEFAULT_SSH_LOGIN_SETTINGS, type SshLoginSettings } from './ssh-login/ssh-login-settings';
import {
  argvWithTrustedHostKey,
  defaultSshRunner,
  deriveLocalForwardPort,
  type SshRunner,
  tunnelFailureResult,
} from './ssh-login/ssh-runner';

/**
 * Session wiring (host-shell): picker select -> SSH probe/tunnel for
 * ssh-forward entries -> handshake -> setActiveRemoteServer -> auth
 * session refetch against the remote origin -> epoch/cache teardown
 * on switch/disconnect.
 *
 * Failure is honest and never half-switches: the active endpoint
 * only moves after the handshake proves the target answers like a
 * Dockflow server, and a failed candidate tunnel is torn down while
 * the previous server's tunnel keeps running. `needs-auth` is a
 * successful switch with no session on that server yet — the user
 * signs in on that server's own origin; Dockflow never collects,
 * sends or stores a password. SSH-forward entries need the desktop
 * shell runner (Tauri, ssh-runner.ts): without one the state says so
 * instead of pretending the tunnel exists. With one, the probe
 * proves the system login (`id -un`), TOFU trust is persisted per
 * server (known-host-keys.ts) before the one accept-new retry, and
 * the `ssh -N -L` tunnel lives until switch/disconnect replaces it.
 * When the probe verified a system username but the server still
 * has no session (`needs-auth`), the client completes the server's
 * login challenge by signing it locally with the user's key
 * (complete-remote-login-challenge.ts) — only the signature
 * travels, never a secret. Without a local signer (plain web
 * client) that step is reported unavailable, not faked.
 */

export type RemoteSessionFailureKind =
  | 'unreachable'
  | 'not-dockflow'
  | 'unhealthy'
  | 'host-key-mismatch'
  | 'host-key-rejected'
  | 'auth-denied'
  | 'ssh-bootstrap-unavailable'
  | 'invalid-plan'
  | 'unknown';

export type RemoteSessionState =
  | { status: 'same-origin' }
  | { status: 'connecting'; serverId: string; name: string }
  | {
      status: 'connected';
      serverId: string;
      name: string;
      userId: string;
      username: string | null;
      /** System username verified by the SSH bootstrap, when it ran. */
      verifiedUsername: string | null;
      /** Identity the server verified from a locally signed challenge. */
      challengeIdentity: string | null;
      version: string | null;
    }
  | {
      status: 'needs-auth';
      serverId: string;
      name: string;
      /** Origin now active; sign-in happens against this server. */
      origin: string;
      verifiedUsername: string | null;
      /** Identity verified by challenge signature, when that ran. */
      challengeIdentity: string | null;
      /**
       * Why challenge login did not produce a session (no local
       * signer in the web client, signing/verify failure), or null
       * when it was not applicable. Sign-in on the server's own
       * origin remains available either way.
       */
      challengeLoginError: string | null;
      version: string | null;
    }
  | { status: 'host-key-prompt'; serverId: string; name: string; fingerprint: string }
  | {
      status: 'error';
      serverId: string;
      name: string;
      kind: RemoteSessionFailureKind;
      error: string;
      retryable: boolean;
    };

export interface RemoteSessionUser {
  userId: string;
  username: string | null;
}

export interface ConnectRemoteServerDeps {
  handshake?: (entry: RemoteServerEntry) => Promise<RemoteServerHandshake>;
  /** Session on the entry's own origin; null = signed out there. */
  fetchSession?: (entry: RemoteServerEntry) => Promise<RemoteSessionUser | null>;
  /**
   * Executes SSH probe/tunnel plans. Undefined = the desktop shell
   * runner when present, none in the plain web client. Explicit
   * null forces the honest `ssh-bootstrap-unavailable` state.
   */
  sshRunner?: SshRunner | null;
  /**
   * Challenge-login step after probe+tunnel+handshake leave the
   * server at needs-auth. Defaults to the real challenge/sign/
   * verify flow over the runner's local signer; injectable in tests.
   */
  challengeLogin?: (args: {
    entry: RemoteServerEntry;
    username: string;
    sign: (challenge: string) => Promise<string>;
  }) => Promise<RemoteLoginChallengeResult>;
  sshSettings?: SshLoginSettings;
  /** Persisted TOFU fingerprint lookup; defaults to known-host-keys. */
  knownHostKeyFingerprint?: (entry: RemoteServerEntry) => string | null;
  /** Persist a trusted fingerprint; defaults to known-host-keys. */
  trustHostKey?: (entry: RemoteServerEntry, fingerprint: string, target: string) => void;
  handshakeTimeoutMs?: number;
  /** Origin serving this client; defaults to location.origin. */
  currentOrigin?: string | null;
}

let state: RemoteSessionState = { status: 'same-origin' };
let attempt = 0;
let restoreAttempted = false;
let pendingHostKey: {
  entry: RemoteServerEntry;
  deps: ConnectRemoteServerDeps;
  fingerprint: string;
} | null = null;
/** Tunnel serving the currently active endpoint, if ssh-forward. */
let activeTunnel: { serverId: string; runner: SshRunner } | null = null;
/** Last successful switch, for needs-auth recheck after sign-in. */
let lastSwitch: {
  entry: RemoteServerEntry;
  effective: RemoteServerEntry;
  deps: ConnectRemoteServerDeps;
  verifiedUsername: string | null;
  challengeIdentity: string | null;
  version: string | null;
} | null = null;
const listeners = new Set<() => void>();

export function getRemoteSessionState(): RemoteSessionState {
  return state;
}

export function subscribeRemoteSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setState(next: RemoteSessionState): RemoteSessionState {
  state = next;
  for (const listener of listeners) listener();
  return state;
}

async function defaultFetchSession(entry: RemoteServerEntry): Promise<RemoteSessionUser | null> {
  const response = await fetch(
    resolveRemoteServerEndpoints(entry).apiUrl('/api/auth/get-session'),
    {
      credentials: 'include',
      cache: 'no-store',
    },
  );
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error(`Session check answered HTTP ${response.status}`);
  const body: unknown = await response.json().catch((error) => {
    ignoreCaughtError(
      'parse remote session body',
      error,
      'a non-JSON session body reads as no signed-in user',
    );
    return null;
  });
  const user = body && typeof body === 'object' ? (body as Record<string, unknown>).user : null;
  if (!user || typeof user !== 'object') return null;
  const record = user as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id) return null;
  return {
    userId: record.id,
    username: typeof record.name === 'string' && record.name ? record.name : null,
  };
}

function failure(
  entry: RemoteServerEntry,
  kind: RemoteSessionFailureKind,
  error: string,
  retryable: boolean,
): RemoteSessionState {
  return setState({
    status: 'error',
    serverId: entry.id,
    name: entry.name,
    kind,
    error,
    retryable,
  });
}

function classifyHandshake(
  entry: RemoteServerEntry,
  handshake: RemoteServerHandshake,
): RemoteSessionState | null {
  if (handshake.ok) return null;
  if (handshake.status === null) {
    return failure(entry, 'unreachable', handshake.error ?? 'Unreachable', true);
  }
  if (handshake.database === false) {
    return failure(entry, 'unhealthy', handshake.error ?? 'Server database is unhealthy', true);
  }
  return failure(entry, 'not-dockflow', handshake.error ?? 'Not a Dockflow server', false);
}

type SshBootstrapOutcome =
  | {
      effective: RemoteServerEntry;
      verifiedUsername: string | null;
      runner: SshRunner;
      tunnel: { serverId: string; runner: SshRunner };
    }
  | RemoteSessionState
  | 'stale';

function sshFailure(
  entry: RemoteServerEntry,
  deps: ConnectRemoteServerDeps,
  run: { exitCode: number; stdout: string; stderr: string },
  settings: SshLoginSettings,
  userConfirmedFingerprint: string | undefined,
  target: string,
): { retryWithTrustedArgv: true; fingerprint: string } | RemoteSessionState {
  const result = classifySshLoginResult(run);
  if (result.status === 'ok') return failure(entry, 'unknown', 'SSH login failed', false);
  if (result.kind === 'host-key-unknown' && result.fingerprint) {
    const trust = decideHostKeyTrust({
      policy: settings.strictHostKeyChecking,
      knownFingerprint: deps.knownHostKeyFingerprint?.(entry) ?? knownHostKeyFingerprint(entry.id),
      presentedFingerprint: result.fingerprint,
      userConfirmed: userConfirmedFingerprint === result.fingerprint,
    });
    if (trust.decision === 'prompt') {
      pendingHostKey = { entry, deps, fingerprint: result.fingerprint };
      return setState({
        status: 'host-key-prompt',
        serverId: entry.id,
        name: entry.name,
        fingerprint: result.fingerprint,
      });
    }
    if (trust.decision === 'reject-mismatch') {
      return failure(entry, 'host-key-mismatch', trust.reason, false);
    }
    if (trust.decision !== 'trust-new' && trust.decision !== 'trust-known') {
      return failure(entry, 'host-key-rejected', trust.reason, false);
    }
    // Trusted: persist before the accept-new retry, so the decision
    // survives even if auth then fails.
    if (deps.trustHostKey) deps.trustHostKey(entry, result.fingerprint, target);
    else trustKnownHostKey({ serverId: entry.id, fingerprint: result.fingerprint, target });
    return { retryWithTrustedArgv: true, fingerprint: result.fingerprint };
  }
  if (result.kind === 'host-key-mismatch') {
    return failure(
      entry,
      'host-key-mismatch',
      'Host key changed; remove the old key out of band before trusting a new one',
      false,
    );
  }
  if (result.kind === 'auth-denied') {
    return failure(
      entry,
      'auth-denied',
      'SSH authentication denied — check the SSH key/agent for this server; Dockflow never asks for a password',
      false,
    );
  }
  return failure(entry, 'unreachable', `SSH login failed (${result.kind})`, result.retryable);
}

/**
 * SSH-forward leg: probe (system-login proof + TOFU) -> tunnel.
 * The tunnel is started but not yet adopted: the caller adopts it
 * only once handshake+session prove the switch, and tears the
 * candidate down on any failure so the old server stays live.
 */
async function runSshBootstrapLeg(
  entry: RemoteServerEntry,
  deps: ConnectRemoteServerDeps,
  options: { userConfirmedFingerprint?: string },
  stale: () => boolean,
): Promise<SshBootstrapOutcome> {
  const baseSettings = deps.sshSettings ?? DEFAULT_SSH_LOGIN_SETTINGS;
  const settings: SshLoginSettings = {
    ...baseSettings,
    localForwardPort: deriveLocalForwardPort(entry.id, baseSettings.localForwardPort),
  };
  // Probe always asks, so a first-seen fingerprint surfaces for the
  // TOFU decision + persistence even under accept-new policy (which
  // would otherwise trust silently inside OpenSSH). The decision
  // itself uses the configured policy in sshFailure.
  const probePlan = buildSshBootstrapPlan(entry, 'probe', {
    ...settings,
    strictHostKeyChecking: 'ask',
  });
  const tunnelPlan = buildSshBootstrapPlan(entry, 'tunnel', settings);
  if (!probePlan.ok || !tunnelPlan.ok) {
    return failure(entry, 'invalid-plan', 'SSH login plan is invalid', false);
  }
  const runner = deps.sshRunner === undefined ? await defaultSshRunner() : deps.sshRunner;
  if (stale()) return 'stale';
  if (!runner) {
    return failure(
      entry,
      'ssh-bootstrap-unavailable',
      'SSH login needs the desktop shell; this client cannot start the tunnel',
      false,
    );
  }

  let trustedFingerprint: string | null = options.userConfirmedFingerprint ?? null;
  let trustPersisted = false;
  const withTrust = (plan: SshBootstrapPlan): SshBootstrapPlan =>
    trustedFingerprint ? { ...plan, argv: argvWithTrustedHostKey(plan.argv) } : plan;

  let probe = await runner
    .probe(withTrust(probePlan.plan))
    .catch((caught: unknown) => tunnelFailureResult(caught));
  if (stale()) return 'stale';
  let classified = classifySshLoginResult(probe);
  if (classified.status === 'error') {
    const outcome = sshFailure(
      entry,
      deps,
      probe,
      settings,
      options.userConfirmedFingerprint,
      probePlan.plan.target,
    );
    if (!('retryWithTrustedArgv' in outcome)) return outcome;
    trustedFingerprint = outcome.fingerprint;
    trustPersisted = true; // sshFailure persisted before the retry
    probe = await runner
      .probe(withTrust(probePlan.plan))
      .catch((caught: unknown) => tunnelFailureResult(caught));
    if (stale()) return 'stale';
    classified = classifySshLoginResult(probe);
    if (classified.status === 'error') {
      // One trusted retry only; a second unknown key is a rejection,
      // never a prompt loop.
      if (classified.kind === 'host-key-unknown') {
        return failure(entry, 'host-key-rejected', 'Host key was not accepted by OpenSSH', false);
      }
      const retryOutcome = sshFailure(
        entry,
        deps,
        probe,
        settings,
        trustedFingerprint,
        probePlan.plan.target,
      );
      return 'retryWithTrustedArgv' in retryOutcome
        ? failure(entry, 'host-key-rejected', 'Host key was not accepted by OpenSSH', false)
        : retryOutcome;
    }
  }
  if (trustedFingerprint && !trustPersisted) {
    if (deps.trustHostKey) deps.trustHostKey(entry, trustedFingerprint, probePlan.plan.target);
    else {
      trustKnownHostKey({
        serverId: entry.id,
        fingerprint: trustedFingerprint,
        target: probePlan.plan.target,
      });
    }
  }
  const verifiedUsername = classified.status === 'ok' ? classified.verifiedUsername : null;

  try {
    await runner.startTunnel(withTrust(tunnelPlan.plan));
  } catch (caught) {
    if (stale()) return 'stale';
    const outcome = sshFailure(
      entry,
      deps,
      tunnelFailureResult(caught),
      settings,
      trustedFingerprint ?? undefined,
      tunnelPlan.plan.target,
    );
    return 'retryWithTrustedArgv' in outcome
      ? failure(entry, 'host-key-rejected', 'Host key was not accepted by OpenSSH', false)
      : outcome;
  }
  if (stale()) {
    // A newer attempt owns the session; do not leak this tunnel
    // unless it is the one already serving the active endpoint.
    if (activeTunnel?.serverId !== entry.id) {
      await runner.stopTunnel(entry.id).catch((error) => {
        reportCaughtError('stop stale remote tunnel', error);
      });
    }
    return 'stale';
  }
  return {
    effective: { ...entry, origin: tunnelPlan.plan.origin },
    verifiedUsername,
    runner,
    tunnel: { serverId: entry.id, runner },
  };
}

/**
 * Connect to `entry`. Resolves with the resulting state; the caller
 * persists the selection only on `connected` / `needs-auth` (the
 * endpoint actually moved), so a failed pick never overwrites the
 * last working selection.
 */
export async function connectRemoteServer(
  entry: RemoteServerEntry,
  deps: ConnectRemoteServerDeps = {},
  options: { userConfirmedFingerprint?: string } = {},
): Promise<RemoteSessionState> {
  const myAttempt = ++attempt;
  const stale = () => myAttempt !== attempt;
  pendingHostKey = null;
  setState({ status: 'connecting', serverId: entry.id, name: entry.name });

  let effective = entry;
  let verifiedUsername: string | null = null;
  let sshRunner: SshRunner | null = null;
  let candidateTunnel: { serverId: string; runner: SshRunner } | null = null;
  const abandonCandidate = async () => {
    if (candidateTunnel && activeTunnel?.serverId !== candidateTunnel.serverId) {
      await candidateTunnel.runner.stopTunnel(candidateTunnel.serverId).catch((error) => {
        reportCaughtError('stop abandoned remote tunnel', error);
      });
    }
    candidateTunnel = null;
  };

  if (entry.transport === 'ssh-forward') {
    const outcome = await runSshBootstrapLeg(entry, deps, options, stale);
    if (outcome === 'stale') return state;
    if (!('effective' in outcome)) return outcome;
    effective = outcome.effective;
    verifiedUsername = outcome.verifiedUsername;
    sshRunner = outcome.runner;
    candidateTunnel = outcome.tunnel;
  }

  const handshake = await (deps.handshake
    ? deps.handshake(effective)
    : handshakeRemoteServer(effective, omitUndefined({ timeoutMs: deps.handshakeTimeoutMs })));
  if (stale()) {
    await abandonCandidate();
    return state;
  }
  const handshakeFailure = classifyHandshake(entry, handshake);
  if (handshakeFailure) {
    await abandonCandidate();
    return handshakeFailure;
  }

  let user: RemoteSessionUser | null;
  try {
    user = await (deps.fetchSession ?? defaultFetchSession)(effective);
  } catch (caught) {
    await abandonCandidate();
    if (stale()) return state;
    return failure(
      entry,
      'unreachable',
      caught instanceof Error ? caught.message : 'Session check failed',
      true,
    );
  }
  if (stale()) {
    await abandonCandidate();
    return state;
  }

  // Challenge login: probe verified who the system says we are and
  // the server still has no session, so prove key possession by
  // signing the server's challenge locally. Only the signature
  // travels. Failure never fails the switch — it lands in
  // needs-auth with the reason, sign-in on the server still open.
  let challengeIdentity: string | null = null;
  let challengeLoginError: string | null = null;
  if (!user && verifiedUsername && sshRunner) {
    const runner = sshRunner;
    try {
      const result = await (deps.challengeLogin ?? completeRemoteLoginChallenge)({
        entry: effective,
        username: verifiedUsername,
        sign: (challenge) => runner.signChallenge(challenge, entry.ssh?.identityFile ?? null),
      });
      if (stale()) {
        await abandonCandidate();
        return state;
      }
      challengeIdentity = result.verifiedIdentity;
      // The verify response set the session cookie; confirm through
      // the normal session read, falling back to the user the
      // server itself reported for the verified signature.
      user = await (deps.fetchSession ?? defaultFetchSession)(effective).catch((error) => {
        ignoreCaughtError(
          'recheck session after challenge login',
          error,
          'the user reported by challenge verification is used instead',
        );
        return null;
      });
      if (stale()) {
        await abandonCandidate();
        return state;
      }
      user ??= result.user;
      if (!user) {
        challengeLoginError =
          'Challenge signature verified, but the server has no session for this identity yet';
      }
    } catch (caught) {
      if (stale()) {
        await abandonCandidate();
        return state;
      }
      challengeLoginError =
        caught instanceof Error ? caught.message : 'Challenge login failed';
    }
  } else if (!user && entry.authMethod === 'ssh-key' && !sshRunner) {
    // Plain web client (or a direct entry): no local key to sign
    // with here, and Dockflow will not ask for the secret instead.
    challengeLoginError =
      'Challenge login needs the desktop shell to sign locally; this client cannot sign';
  }

  // The switch itself: epoch bump + teardown handlers (auth session
  // refetch against the new origin, socket close) + provider remount
  // via useEndpointEpoch all hang off this one call. Only now is the
  // previous tunnel retired — until here it kept the old server live.
  const previousTunnel = activeTunnel;
  activeTunnel = candidateTunnel;
  candidateTunnel = null;
  lastSwitch = {
    entry,
    effective,
    deps,
    verifiedUsername,
    challengeIdentity,
    version: handshake.version,
  };
  setActiveRemoteServer(effective);
  if (previousTunnel && previousTunnel.serverId !== activeTunnel?.serverId) {
    await previousTunnel.runner.stopTunnel(previousTunnel.serverId).catch((error) => {
      reportCaughtError('stop previous remote tunnel', error);
    });
  }
  if (!user) {
    return setState({
      status: 'needs-auth',
      serverId: entry.id,
      name: entry.name,
      origin: effective.origin,
      verifiedUsername,
      challengeIdentity,
      challengeLoginError,
      version: handshake.version,
    });
  }
  return setState({
    status: 'connected',
    serverId: entry.id,
    name: entry.name,
    userId: user.userId,
    username: user.username,
    verifiedUsername,
    challengeIdentity,
    version: handshake.version,
  });
}

/**
 * Needs-auth recheck: after signing in on the active server, ask it
 * again for a session. Stays in needs-auth (tunnel and endpoint
 * untouched) while still signed out; flips to connected once the
 * server reports a session.
 */
export async function recheckRemoteSession(): Promise<RemoteSessionState> {
  if (state.status !== 'needs-auth' || !lastSwitch) return state;
  const { entry, effective, deps, verifiedUsername, challengeIdentity, version } = lastSwitch;
  let user: RemoteSessionUser | null;
  try {
    user = await (deps.fetchSession ?? defaultFetchSession)(effective);
  } catch {
    return state;
  }
  if (!user || state.status !== 'needs-auth' || state.serverId !== entry.id) return state;
  return setState({
    status: 'connected',
    serverId: entry.id,
    name: entry.name,
    userId: user.userId,
    username: user.username,
    verifiedUsername,
    challengeIdentity,
    version,
  });
}

/** TOFU prompt accepted: rerun the bootstrap trusting that fingerprint. */
export async function confirmPendingHostKey(): Promise<RemoteSessionState> {
  const pending = pendingHostKey;
  if (!pending) return state;
  pendingHostKey = null;
  return connectRemoteServer(pending.entry, pending.deps, {
    userConfirmedFingerprint: pending.fingerprint,
  });
}

export function cancelPendingHostKey(): RemoteSessionState {
  const pending = pendingHostKey;
  pendingHostKey = null;
  if (!pending) return state;
  return failure(pending.entry, 'host-key-rejected', 'Host key not trusted', false);
}

/** Back to same-origin: epoch bump + teardown + tunnel stop. */
export function disconnectRemoteServer(): RemoteSessionState {
  attempt += 1;
  pendingHostKey = null;
  lastSwitch = null;
  const tunnel = activeTunnel;
  activeTunnel = null;
  if (tunnel)
    void tunnel.runner.stopTunnel(tunnel.serverId).catch((error) => {
      reportCaughtError('stop remote tunnel on disconnect', error);
    });
  setActiveRemoteServer(null);
  return setState({ status: 'same-origin' });
}

/**
 * Startup restore: reconnect the persisted selection once. A failed
 * restore keeps the persisted selection (retry stays possible) and
 * leaves the endpoint on same-origin with an honest error state.
 */
export async function restorePersistedRemoteServer(
  deps: ConnectRemoteServerDeps = {},
  registry: RemoteServerRegistry = loadRemoteServerRegistry(),
): Promise<RemoteSessionState> {
  if (restoreAttempted) return state;
  restoreAttempted = true;
  const entry = activeRemoteServer(registry);
  if (!entry || getActiveRemoteServer()?.id === entry.id) return state;
  // The seeded current-origin entry IS this deployment: same-origin
  // session handling already covers it. Connecting to it as a remote
  // server would park a needs-auth dialog over the normal sign-in.
  const currentOrigin =
    deps.currentOrigin ?? (typeof location === 'undefined' ? null : location.origin);
  if (currentOrigin && entry.origin === currentOrigin) return state;
  return connectRemoteServer(entry, deps);
}

/** Test seam: module state is a singleton by design. */
export function resetRemoteSessionForTests(): void {
  attempt += 1;
  restoreAttempted = false;
  pendingHostKey = null;
  lastSwitch = null;
  const tunnel = activeTunnel;
  activeTunnel = null;
  if (tunnel)
    void tunnel.runner.stopTunnel(tunnel.serverId).catch((error) => {
      reportCaughtError('stop remote tunnel on reset', error);
    });
  setActiveRemoteServer(null);
  setState({ status: 'same-origin' });
}
