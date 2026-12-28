import { getActiveRemoteServer, setActiveRemoteServer } from './active-endpoint';
import { handshakeRemoteServer, type RemoteServerHandshake } from './handshake-remote-server';
import { activeRemoteServer } from './remote-server-registry-ops';
import { planRemoteServerLogin, type RemoteServerLoginPlan } from './remote-server-session';
import { loadRemoteServerRegistry } from './remote-server-store';
import type { RemoteServerEntry, RemoteServerRegistry } from './remote-server-types';
import { resolveRemoteServerEndpoints } from './resolve-remote-server-endpoints';
import { classifySshLoginResult } from './ssh-login/classify-ssh-login-result';
import { decideHostKeyTrust } from './ssh-login/decide-host-key-trust';
import { DEFAULT_SSH_LOGIN_SETTINGS, type SshLoginSettings } from './ssh-login/ssh-login-settings';

/**
 * Session wiring (host-shell track B): picker select -> handshake ->
 * setActiveRemoteServer -> auth session refetch against the remote
 * origin -> epoch/cache teardown on switch/disconnect.
 *
 * Failure is honest and never half-switches: the active endpoint
 * only moves after the handshake proves the target answers like a
 * Dockflow server. `needs-auth` is a successful switch with no
 * session on that server yet — the user signs in on that server's
 * own origin (system login / SSH key); Dockflow never collects,
 * sends or stores a password. SSH-forward entries need a bootstrap
 * runner (Tauri/companion, later slice): without one the state says
 * so instead of pretending the tunnel exists. With a runner, the
 * #111 plan + TOFU decision + result classification drive the
 * host-key prompt here.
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
      version: string | null;
    }
  | { status: 'needs-auth'; serverId: string; name: string; version: string | null }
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

/** Raw result of one OpenSSH bootstrap run, classified here. */
export interface SshBootstrapRunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface ConnectRemoteServerDeps {
  handshake?: (entry: RemoteServerEntry) => Promise<RemoteServerHandshake>;
  /** Session on the entry's own origin; null = signed out there. */
  fetchSession?: (entry: RemoteServerEntry) => Promise<RemoteSessionUser | null>;
  /**
   * Executes the SSH bootstrap plan (Tauri/companion runner).
   * Absent in the plain web client, where ssh-forward honestly
   * reports `ssh-bootstrap-unavailable`.
   */
  runSshBootstrap?: (
    plan: RemoteServerLoginPlan,
    entry: RemoteServerEntry,
    options: { userConfirmedFingerprint: string | null },
  ) => Promise<SshBootstrapRunResult>;
  sshSettings?: SshLoginSettings;
  knownHostKeyFingerprint?: (entry: RemoteServerEntry) => string | null;
  handshakeTimeoutMs?: number;
}

let state: RemoteSessionState = { status: 'same-origin' };
let attempt = 0;
let restoreAttempted = false;
let pendingHostKey: {
  entry: RemoteServerEntry;
  deps: ConnectRemoteServerDeps;
  fingerprint: string;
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
  const body: unknown = await response.json().catch(() => null);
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
  { effective: RemoteServerEntry; verifiedUsername: string | null } | RemoteSessionState | 'stale';

/** SSH-forward leg: plan -> runner -> classify -> TOFU. See header. */
async function runSshBootstrapLeg(
  entry: RemoteServerEntry,
  deps: ConnectRemoteServerDeps,
  options: { userConfirmedFingerprint?: string },
  stale: () => boolean,
): Promise<SshBootstrapOutcome> {
  const settings = deps.sshSettings ?? DEFAULT_SSH_LOGIN_SETTINGS;
  const plan = planRemoteServerLogin(entry, {
    localForwardPort: settings.localForwardPort,
    remotePort: settings.remotePort ?? undefined,
    strictHostKeyChecking: settings.strictHostKeyChecking,
  });
  if (!plan) return failure(entry, 'invalid-plan', 'SSH login plan is invalid', false);
  if (!deps.runSshBootstrap) {
    return failure(
      entry,
      'ssh-bootstrap-unavailable',
      'SSH login needs the desktop shell; this client cannot start the tunnel',
      false,
    );
  }
  const run = await deps
    .runSshBootstrap(plan, entry, {
      userConfirmedFingerprint: options.userConfirmedFingerprint ?? null,
    })
    .catch((caught: unknown) => ({
      exitCode: 1,
      stdout: '',
      stderr: caught instanceof Error ? caught.message : 'SSH bootstrap failed',
    }));
  if (stale()) return 'stale';
  const result = classifySshLoginResult(run);
  if (result.status === 'error') {
    if (result.kind === 'host-key-unknown' && result.fingerprint) {
      const trust = decideHostKeyTrust({
        policy: settings.strictHostKeyChecking,
        knownFingerprint: deps.knownHostKeyFingerprint?.(entry) ?? null,
        presentedFingerprint: result.fingerprint,
        userConfirmed: options.userConfirmedFingerprint === result.fingerprint,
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
      // trust-new/known but ssh still refused: one confirmed retry.
      if (!options.userConfirmedFingerprint) {
        return connectRemoteServer(entry, deps, {
          userConfirmedFingerprint: result.fingerprint,
        });
      }
      return failure(entry, 'host-key-rejected', trust.reason, false);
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
      return failure(entry, 'auth-denied', 'SSH authentication denied', false);
    }
    return failure(entry, 'unreachable', `SSH login failed (${result.kind})`, result.retryable);
  }
  return {
    effective: { ...entry, origin: plan.origin },
    verifiedUsername: result.verifiedUsername,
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

  if (entry.transport === 'ssh-forward') {
    const outcome = await runSshBootstrapLeg(entry, deps, options, stale);
    if (outcome === 'stale') return state;
    if (!('effective' in outcome)) return outcome;
    effective = outcome.effective;
    verifiedUsername = outcome.verifiedUsername;
  }

  const handshake = await (deps.handshake
    ? deps.handshake(effective)
    : handshakeRemoteServer(effective, { timeoutMs: deps.handshakeTimeoutMs }));
  if (stale()) return state;
  const handshakeFailure = classifyHandshake(entry, handshake);
  if (handshakeFailure) return handshakeFailure;

  let user: RemoteSessionUser | null;
  try {
    user = await (deps.fetchSession ?? defaultFetchSession)(effective);
  } catch (caught) {
    if (stale()) return state;
    return failure(
      entry,
      'unreachable',
      caught instanceof Error ? caught.message : 'Session check failed',
      true,
    );
  }
  if (stale()) return state;

  // The switch itself: epoch bump + teardown handlers (auth session
  // refetch against the new origin, socket close) + provider remount
  // via useEndpointEpoch all hang off this one call.
  setActiveRemoteServer(effective);
  if (!user) {
    return setState({
      status: 'needs-auth',
      serverId: entry.id,
      name: entry.name,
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
    version: handshake.version,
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

/** Back to same-origin: epoch bump + teardown, selection cleared by caller. */
export function disconnectRemoteServer(): RemoteSessionState {
  attempt += 1;
  pendingHostKey = null;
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
  return connectRemoteServer(entry, deps);
}

/** Test seam: module state is a singleton by design. */
export function resetRemoteSessionForTests(): void {
  attempt += 1;
  restoreAttempted = false;
  pendingHostKey = null;
  setActiveRemoteServer(null);
  setState({ status: 'same-origin' });
}
