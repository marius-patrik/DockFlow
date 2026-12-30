import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, chmod, constants, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { githubConnections } from '@dockflow/client/db/github-auth-schema';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  GITHUB_DOTCOM,
  githubApiBaseUrl,
  githubDeviceUrl,
  normalizeGithubHostname,
} from '@dockflow/client/lib/github-enterprise';
import { assessGithubPatScopes } from '@dockflow/client/lib/github-pat/assess-github-pat-scopes';
import { assessGithubPatExpiration } from '@dockflow/client/lib/github-pat/github-pat-expiration';
import { normalizeGithubPat } from '@dockflow/client/lib/github-pat/normalize-github-pat';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { resolveGithubStoredHostname } from '@dockflow/client/lib/resolve-github-stored-hostname';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
} from '@dockflow/plugin-forge/functions/github-enterprise';
import { normalizeGithubPat } from '@dockflow/plugin-forge/functions/github-pat/normalize-github-pat';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { decryptPassword, encryptPassword } from './db-drivers';
import { fetchUpstream } from './fetch-upstream';
import { deviceFlowError } from './github-device-flow/device-flow-error';
import { ghEnvironment } from './github-device-flow/gh-environment';
import { parseDeviceFlowOutput } from './github-device-flow/parse-device-flow-output';
import {
  type GithubDeviceFlowConfig,
  resolveDeviceFlowConfig,
} from './github-device-flow/resolve-device-flow-config';
import type { OauthHttpPost } from './github-oauth/oauth-http';
import { pollAccessToken } from './github-oauth/poll-access-token';
import { requestDeviceCode } from './github-oauth/request-device-code';
import { type GithubOauthConfig, resolveOauthConfig } from './github-oauth/resolve-oauth-config';
import { protectedProcedure, requireDb, t } from './procedure';
import { stripAnsiEscapes } from './strip-ansi-escapes';

/**
 * GitHub login: gh CLI device flow, personal access token
 * (`connectPat`), or the own-OAuth-app flow — all options supported.
 *
 * This is the no-OAuth-app path: it needs no GITHUB_CLIENT_ID/SECRET and
 * no callback URL, so it works on 127.0.0.1 / tailnet origins where a
 * registered OAuth app callback cannot. The server spawns `gh` with a
 * per-user GH_CONFIG_DIR (data/gh/<userId>/, mode 0700), parses the
 * one-time device code + https://github.com/login/device URL from its
 * output, and keeps the process handle while gh polls GitHub. The user
 * enters the code in their own browser; on success the token is read
 * back with `gh auth token`, the identity is confirmed against
 * GET https://api.github.com/user, and the token is stored encrypted
 * (same AES-256-GCM helper as database-connection passwords) in the
 * github_connections table. The token is never sent to the client and
 * never logged.
 *
 * Scopes: gh's OAuth app requests repo, read:org and gist by default.
 * The GitHub panel needs repo (private repos, issues, PRs) and
 * read:user (viewer); we additionally request workflow (Actions /
 * workflow files), user:email (identity) and project (ProjectV2
 * GraphQL) via --scopes, supported by
 * gh >= 2.x (`gh auth login --help`). Granted scopes are read back from
 * the x-oauth-scopes response header and stored on the connection row.
 *
 * `--insecure-storage` is deliberate: without it gh prefers the system
 * keyring, which is shared across Dockflow accounts on this machine and
 * would break per-user isolation (and `gh auth token` under a per-user
 * GH_CONFIG_DIR). Plain-text hosts.yml inside the 0700 per-user config
 * dir, plus the encrypted copy in Postgres, is the isolation boundary.
 * data/ is not in the repo .gitignore, so a `*` .gitignore is dropped
 * into data/gh/ on first use to keep tokens out of git.
 *
 * Binary: GH_BIN env override, default /usr/bin/gh. The option is
 * host-configurable (enable/disable, binary, extra scopes, default
 * hostname) via resolve-device-flow-config.ts; status reports
 * `deviceFlowEnabled` so clients can offer the other sign-in
 * options when a host turns this one off.
 *
 * OAuth app (`startOauth`): the same device-code UX over plain
 * HTTPS with a registered OAuth app — public client_id only, no
 * secret anywhere (resolve-oauth-config.ts; repo-default client_id
 * for github.com, env overrides, `DOCKFLOW_GITHUB_OAUTH=off`
 * disables). The server requests the code, polls honouring
 * interval/slow_down until expiry, confirms identity and stores
 * the token encrypted with authMethod 'oauth'. Status reports
 * `oauthConfigured` so the client can show honest setup guidance
 * when no client_id applies on the host.
 */

const ROOT = process.cwd();
const GH_HOSTNAME = GITHUB_DOTCOM;
/** GitHub device codes live 15 minutes; gh polls until then. */
const CODE_LIFETIME_MS = 15 * 60 * 1000;
/** How long `start` waits for gh to print the one-time code. */
const CODE_WAIT_MS = 45 * 1000;

export interface GithubAuthStatus {
  state: 'not-connected' | 'pending' | 'connected' | 'expired' | 'error';
  login: string | null;
  avatarUrl: string | null;
  scopes: string | null;
  /** One-time device code; only while pending. */
  code: string | null;
  url: string | null;
  expiresAt: string | null;
  error: string | null;
  ghAvailable: boolean;
  /** Host allows the gh device-flow option (DOCKFLOW_GITHUB_DEVICE_FLOW). */
  deviceFlowEnabled: boolean;
  /**
   * Own OAuth app option is configured on this host (public
   * client_id present and not disabled); false = show setup guidance.
   */
  oauthConfigured: boolean;
  /** Host allows the own-OAuth-app option (DOCKFLOW_GITHUB_OAUTH). */
  oauthEnabled: boolean;
  /** Host the OAuth app is registered on, when bound by config. */
  oauthHostname: string | null;
  /** How the stored token was obtained; null when not connected. */
  authMethod: 'device' | 'pat' | 'oauth' | null;
  /**
   * Expiration of the just-connected personal access token (ISO
   * 8601), from GitHub's `github-authentication-token-expiration`
   * header; null for a non-expiring token, an unparseable header,
   * or any non-PAT state. Distinct from `expiresAt`, which is the
   * pending device code's lifetime.
   */
  tokenExpiresAt: string | null;
  /** Connected (or connecting) host: github.com or GHES hostname. */
  hostname: string;
}

interface Flow {
  /** 'device' = gh CLI process; 'oauth' = own OAuth app over HTTPS. */
  kind: 'device' | 'oauth';
  hostname: string;
  proc: ChildProcess | null;
  /** OAuth polling credential; server-only, never in status. */
  deviceCode: string | null;
  pollTimer: ReturnType<typeof setTimeout> | null;
  pollIntervalMs: number;
  state: 'pending' | 'connected' | 'expired' | 'error';
  code: string | null;
  url: string;
  expiresAt: number;
  login: string | null;
  avatarUrl: string | null;
  scopes: string | null;
  error: string | null;
  outputTail: string;
  cancelled: boolean;
  finalizing: boolean;
  expiryTimer: ReturnType<typeof setTimeout> | null;
  codeWaiters: Array<() => void>;
}

/** One device-flow process (or its tombstone) per user. */
const flows = new Map<string, Flow>();
/** Serialises concurrent start calls per user onto one flow. */
const startLocks = new Map<string, { kind: Flow['kind']; promise: Promise<GithubAuthStatus> }>();

/**
 * Run one start at a time per user. A concurrent start of the same
 * option joins it; a start of the other option waits for the first
 * to settle, then runs its own (replacing any pending flow), so a
 * caller never receives the other method's code.
 */
async function startFlow(
  userId: string,
  kind: Flow['kind'],
  run: () => Promise<GithubAuthStatus>,
): Promise<GithubAuthStatus> {
  const inFlight = startLocks.get(userId);
  if (inFlight?.kind === kind) return inFlight.promise;
  if (inFlight)
    await inFlight.promise.catch((error: unknown) => {
      ignoreCaughtError(
        'start flow in github auth',
        error,
        'the original caller owns this failure; this only waits for settlement',
      );
    });
  const promise = run().finally(() => {
    if (startLocks.get(userId)?.promise === promise) startLocks.delete(userId);
  });
  startLocks.set(userId, { kind, promise });
  return promise;
}

/**
 * Host device-flow configuration, or the error naming the invalid
 * variable. Read fresh per call so status/start always agree with
 * the server env; an invalid configuration disables the option
 * (fail-closed) instead of breaking connection status.
 */
function deviceFlowConfig(): { config: GithubDeviceFlowConfig } | { error: string } {
  try {
    return { config: resolveDeviceFlowConfig() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** Own-OAuth-app host configuration, or the error naming the variable. */
function oauthConfig(): { config: GithubOauthConfig } | { error: string } {
  try {
    return { config: resolveOauthConfig() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

function ghBin(): string {
  const resolved = deviceFlowConfig();
  return 'config' in resolved ? resolved.config.bin : process.env.GH_BIN || '/usr/bin/gh';
}

async function ghAvailable(): Promise<boolean> {
  const bin = ghBin();
  // A bare name is resolved via PATH at spawn time; only probe paths.
  if (!bin.includes('/')) return true;
  try {
    await access(bin, constants.X_OK);
    return true;
  } catch (error) {
    ignoreCaughtError(
      'gh available in github auth',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return false;
  }
}

function ghMissingMessage(): string {
  return `GitHub CLI not found at ${ghBin()}. Install gh on the server or set GH_BIN to its path.`;
}

/** Per-user GH_CONFIG_DIR under data/gh/, with the userId sanitised. */
function configDirFor(userId: string): string {
  const sanitised = userId.replace(/[^A-Za-z0-9_-]/g, '_');
  const suffix =
    sanitised === userId ? '' : `-${createHash('sha256').update(userId).digest('hex').slice(0, 8)}`;
  const base = path.join(ROOT, 'data', 'gh');
  const dir = path.join(base, `${sanitised || 'user'}${suffix}`);
  if (!dir.startsWith(base + path.sep)) {
    throw new Error('Invalid user id for GitHub config directory');
  }
  return dir;
}

async function ensureConfigDir(userId: string): Promise<string> {
  const dir = configDirFor(userId);
  const base = path.dirname(dir);
  await mkdir(base, { recursive: true, mode: 0o700 });
  // Keep plaintext gh tokens out of git even though data/ is not ignored
  // at the repo root. `wx` = only create, never clobber.
  await writeFile(path.join(base, '.gitignore'), '*\n', { flag: 'wx' }).catch(() => {});
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await chmod(dir, 0o700).catch((error: unknown) => {
    ignoreCaughtError(
      'ensure config dir in github auth',
      error,
      'best-effort filesystem bookkeeping; the primary outcome stands',
    );
  });
  return dir;
}

/**
 * Outbound proxy for github.com. Direct outbound by default (the
 * anyone-host case: desktop, LAN, VPS). Hosts behind an egress proxy
 * set HTTPS_PROXY or DOCKFLOW_EGRESS_PROXY explicitly — systemd units
 * render DOCKFLOW_EGRESS_PROXY from .dev/ops/defaults.sh (empty =
 * direct). No host-specific proxy is baked in: an unresolvable
 * fallback proxy would break GitHub login on every direct host.
 */
function egressProxy(): string | null {
  const fromEnv =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy;
  if (fromEnv) return fromEnv;
  const override = process.env.DOCKFLOW_EGRESS_PROXY;
  if (override !== undefined) return override || null;
  return null;
}

function ghEnv(configDir: string): NodeJS.ProcessEnv {
  return ghEnvironment({ configDir, env: process.env, proxy: egressProxy() });
}

/**
 * JSON POST for the OAuth device endpoints through the one upstream
 * fetch (SSRF guard, body cap, egress proxy). Form-encoded body with
 * only the public client_id — no secret is sent or exists.
 */
const oauthHttpPost: OauthHttpPost = async (url, params) => {
  const result = await fetchUpstream(
    url,
    omitUndefined({
      method: 'POST',
      headers: [
        ['accept', 'application/json'],
        ['content-type', 'application/x-www-form-urlencoded'],
        ['user-agent', 'Dockflow'],
      ] as [string, string][],
      body: new TextEncoder().encode(new URLSearchParams(params).toString()),
      maxBytes: 64 * 1024,
      timeoutMs: 15_000,
      proxy: egressProxy() ?? undefined,
    }),
  );
  let json: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(result.body).toString('utf8'));
    if (parsed && typeof parsed === 'object') json = parsed as Record<string, unknown>;
  } catch (error) {
    ignoreCaughtError(
      'oauth http post in github auth',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    json = null;
  }
  return { status: result.status, json };
};

/** Run a short gh subcommand (token/logout); stdout is never logged. */
function runGh(
  args: string[],
  configDir: string,
  timeoutMs = 10_000,
): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve) => {
    execFile(
      ghBin(),
      args,
      { env: ghEnv(configDir), timeout: timeoutMs, maxBuffer: 64 * 1024 },
      (error, stdout) => {
        const code =
          error && typeof (error as { code?: unknown }).code === 'number'
            ? ((error as { code: number }).code as number)
            : error
              ? 1
              : 0;
        resolve({ code, stdout: stdout ?? '' });
      },
    );
  });
}

async function getConnectionRow(userId: string) {
  try {
    const db = requireDb();
    const [row] = await db
      .select()
      .from(githubConnections)
      .where(eq(githubConnections.userId, userId))
      .limit(1);
    return row ?? null;
  } catch {
    // No DATABASE_URL, or github_connections not pushed yet: treat as
    // not connected here; persisting after a successful auth surfaces
    // the real error to the user.
    return null;
  }
}

/** Stored token + its host (github.com or GHES), for Octokit/clone URLs. */
export async function getStoredGitHubConnection(
  userId: string,
): Promise<{ token: string; hostname: string } | null> {
  const row = await getConnectionRow(userId);
  if (!row) return null;
  try {
    // Blank persisted hostname is corruption, not github.com: refuse
    // the stored connection rather than send its token (and the
    // sessions handoff) to the wrong host.
    const hostname = resolveGithubStoredHostname(row.hostname);
    if (!hostname) return null;
    return {
      token: decryptPassword(row.tokenEncrypted),
      hostname,
    };
  } catch (error) {
    ignoreCaughtError(
      'get stored git hub connection in github auth',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return null;
  }
}

interface GithubIdentity {
  id: number;
  login: string;
  avatarUrl: string | null;
  scopes: string | null;
  /** Raw `github-authentication-token-expiration` header, if sent. */
  tokenExpiration: string | null;
}

async function fetchIdentity(token: string, hostname: string): Promise<GithubIdentity> {
  // Shared fetcher: Authorization is stripped if a redirect ever leaves
  // api.github.com, body capped while streaming. Egress proxy passed
  // explicitly so identity confirmation works even when the service env
  // has none (see egressProxy).
  const result = await fetchUpstream(
    `${githubApiBaseUrl(hostname)}/user`,
    omitUndefined({
      headers: [
        ['authorization', `Bearer ${token}`],
        ['accept', 'application/vnd.github+json'],
        ['x-github-api-version', '2022-11-28'],
        ['user-agent', 'Dockflow'],
      ] as [string, string][],
      maxBytes: 1024 * 1024,
      timeoutMs: 15_000,
      proxy: egressProxy() ?? undefined,
    }),
  );
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`GitHub API returned ${result.status} while confirming your identity`);
  }
  const data = JSON.parse(Buffer.from(result.body).toString('utf8')) as {
    id?: number | undefined;
    login?: string;
    avatar_url?: string | null;
  };
  if (!data.login || typeof data.id !== 'number') {
    throw new Error('GitHub API returned an unexpected identity payload');
  }
  const scopes = result.headers.find(([key]) => key === 'x-oauth-scopes')?.[1];
  const tokenExpiration = result.headers.find(
    ([key]) => key.toLowerCase() === 'github-authentication-token-expiration',
  )?.[1];
  return {
    id: data.id,
    login: data.login,
    avatarUrl: data.avatar_url ?? null,
    scopes: scopes || null,
    tokenExpiration: tokenExpiration || null,
  };
}

async function persistConnection(
  userId: string,
  token: string,
  identity: GithubIdentity,
  hostname: string,
  authMethod: 'device' | 'pat' | 'oauth' = 'device',
) {
  const db = requireDb();
  const now = new Date();
  const values = {
    userId,
    githubId: identity.id,
    login: identity.login,
    avatarUrl: identity.avatarUrl,
    tokenEncrypted: encryptPassword(token),
    scopes: identity.scopes,
    authMethod,
    hostname,
    updatedAt: now,
  };
  try {
    await db
      .insert(githubConnections)
      .values({ ...values, createdAt: now })
      .onConflictDoUpdate({ target: githubConnections.userId, set: values });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/github_connections/.test(message) && /does not exist|no such table/i.test(message)) {
      throw new Error(
        'GitHub authorised, but the github_connections table does not exist yet. Run `bun run db:push`, then connect again.',
      );
    }
    throw error;
  }
}

/**
 * If gh already holds a token in the user's config dir (e.g. auth
 * succeeded but persisting failed, or the row was deleted), adopt it:
 * confirm identity and store the connection without a new device flow.
 */
async function adoptExistingToken(
  userId: string,
): Promise<(GithubIdentity & { hostname: string }) | null> {
  const dir = configDirFor(userId);
  let hostsYml: string;
  try {
    const { readFile } = await import('node:fs/promises');
    hostsYml = await readFile(path.join(dir, 'hosts.yml'), 'utf8');
  } catch (error) {
    ignoreCaughtError(
      'adopt existing token in github auth',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
  if (!(await ghAvailable())) return null;
  // Top-level hosts.yml keys are the hosts gh holds tokens for.
  const hosts = [...hostsYml.matchAll(/^([A-Za-z0-9.-]+(?::\d+)?):\s*$/gm)].map((m) => m[1]);
  for (const rawHost of hosts.length ? hosts : [GH_HOSTNAME]) {
    let hostname: string;
    try {
      hostname = normalizeGithubHostname(rawHost);
    } catch {
      continue;
    }
    const { code, stdout } = await runGh(['auth', 'token', '--hostname', hostname], dir);
    const token = stdout.trim();
    if (code !== 0 || !token) continue;
    const identity = await fetchIdentity(token, hostname);
    await persistConnection(userId, token, identity, hostname);
    return { ...identity, hostname };
  }
  return null;
}

async function statusShape(
  partial: Partial<GithubAuthStatus> & Pick<GithubAuthStatus, 'state'>,
): Promise<GithubAuthStatus> {
  const resolved = deviceFlowConfig();
  const config = 'config' in resolved ? resolved.config : null;
  const oauth = oauthConfig();
  return {
    login: null,
    avatarUrl: null,
    scopes: null,
    code: null,
    url: null,
    expiresAt: null,
    error: null,
    ghAvailable: await ghAvailable(),
    deviceFlowEnabled: config?.enabled ?? false,
    oauthConfigured: 'config' in oauth && oauth.config.enabled && oauth.config.clientId !== null,
    oauthEnabled: 'config' in oauth && oauth.config.enabled,
    oauthHostname: 'config' in oauth ? oauth.config.hostname : null,
    authMethod: null,
    tokenExpiresAt: null,
    hostname: config?.defaultHostname ?? GH_HOSTNAME,
    ...partial,
  };
}

function flowStatus(flow: Flow): Promise<GithubAuthStatus> {
  return statusShape({
    state: flow.state,
    login: flow.login,
    avatarUrl: flow.avatarUrl,
    scopes: flow.scopes,
    code: flow.state === 'pending' ? flow.code : null,
    url: flow.state === 'pending' ? flow.url : null,
    expiresAt: flow.state === 'pending' ? new Date(flow.expiresAt).toISOString() : null,
    error: flow.error,
    authMethod: flow.kind === 'oauth' ? 'oauth' : 'device',
    hostname: flow.hostname,
  });
}

/** Current connection state: pending flow > stored/adopted > tombstone. */
async function currentStatus(userId: string): Promise<GithubAuthStatus> {
  const flow = flows.get(userId);
  if (flow?.state === 'pending') return flowStatus(flow);

  const row = await getConnectionRow(userId);
  if (row) {
    // Same fail-closed rule as getStoredGitHubConnection: a blank or
    // invalid persisted hostname never reports connected to
    // github.com; fall through to adoption / not-connected instead.
    let hostname: string | null = null;
    try {
      hostname = resolveGithubStoredHostname(row.hostname);
    } catch (error) {
      ignoreCaughtError(
        'current status stored hostname in github auth',
        error,
        'malformed or absent input is an expected validation outcome',
      );
    }
    if (hostname) {
      return statusShape({
        state: 'connected',
        login: row.login,
        avatarUrl: row.avatarUrl,
        scopes: row.scopes,
        authMethod:
          row.authMethod === 'pat' || row.authMethod === 'oauth' ? row.authMethod : 'device',
        hostname,
      });
    }
  }
  try {
    const adopted = await adoptExistingToken(userId);
    if (adopted) {
      flows.delete(userId);
      return statusShape({
        state: 'connected',
        login: adopted.login,
        avatarUrl: adopted.avatarUrl,
        scopes: adopted.scopes,
        authMethod: 'device',
        hostname: adopted.hostname,
      });
    }
  } catch {
    // Adoption is best-effort recovery; fall through to flow state.
  }
  if (flow) return flowStatus(flow);
  return statusShape({ state: 'not-connected' });
}

function wakeCodeWaiters(flow: Flow) {
  for (const resolve of flow.codeWaiters.splice(0)) resolve();
}

function killFlow(flow: Flow) {
  const proc = flow.proc;
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
  try {
    proc.kill('SIGTERM');
  } catch {
    // Already gone.
  }
  const timer = setTimeout(() => {
    try {
      proc.kill('SIGKILL');
    } catch {
      // Already gone.
    }
  }, 5_000);
  timer.unref?.();
}

async function finalizeFlow(userId: string, flow: Flow, configDir: string) {
  flow.finalizing = true;
  try {
    const { code, stdout } = await runGh(['auth', 'token', '--hostname', flow.hostname], configDir);
    const token = stdout.trim();
    if (code !== 0 || !token) {
      throw new Error('GitHub CLI finished but no token was stored; try connecting again.');
    }
    const identity = await fetchIdentity(token, flow.hostname);
    if (flow.cancelled || flows.get(userId) !== flow) return;
    await persistConnection(userId, token, identity, flow.hostname);
    flow.state = 'connected';
    flow.login = identity.login;
    flow.avatarUrl = identity.avatarUrl;
    flow.scopes = identity.scopes;
    flow.code = null;
    flow.error = null;
  } catch (error) {
    flow.state = 'error';
    flow.error = error instanceof Error ? error.message : 'Could not finish GitHub login';
  } finally {
    flow.finalizing = false;
    if (flow.expiryTimer) clearTimeout(flow.expiryTimer);
    wakeCodeWaiters(flow);
  }
}

async function doStart(userId: string, hostname: string): Promise<GithubAuthStatus> {
  const existing = flows.get(userId);
  if (
    existing?.state === 'pending' &&
    existing.kind === 'device' &&
    existing.hostname === hostname
  ) {
    // Concurrent start: hand back the same pending code.
    await waitForCode(existing);
    return flowStatus(existing);
  }
  if (existing?.state === 'pending') {
    // The user picked this option/host over the pending one: abandon
    // that flow instead of handing back its code under this method.
    cancelFlow(userId);
  }

  const resolved = deviceFlowConfig();
  if ('error' in resolved) {
    return statusShape({ state: 'error', hostname, error: resolved.error });
  }
  if (!resolved.config.enabled) {
    return statusShape({
      state: 'error',
      hostname,
      error:
        'The GitHub CLI device flow is disabled on this host ' +
        '(DOCKFLOW_GITHUB_DEVICE_FLOW=off). Use another GitHub sign-in option.',
    });
  }
  const status = await currentStatus(userId);
  if (status.state === 'connected') return status;
  if (!(await ghAvailable())) {
    return statusShape({ state: 'error', error: ghMissingMessage() });
  }

  const configDir = await ensureConfigDir(userId);
  const flow: Flow = {
    kind: 'device',
    hostname,
    proc: null,
    deviceCode: null,
    pollTimer: null,
    pollIntervalMs: 0,
    state: 'pending',
    code: null,
    url: githubDeviceUrl(hostname),
    expiresAt: Date.now() + CODE_LIFETIME_MS,
    login: null,
    avatarUrl: null,
    scopes: null,
    error: null,
    outputTail: '',
    cancelled: false,
    finalizing: false,
    expiryTimer: null,
    codeWaiters: [],
  };
  flows.set(userId, flow);

  const proc = spawn(
    ghBin(),
    [
      'auth',
      'login',
      '--web',
      '--hostname',
      hostname,
      '--git-protocol',
      'https',
      '--insecure-storage',
      // An explicitly empty GITHUB_DEVICE_SCOPES means gh's defaults only.
      ...(resolved.config.extraScopes.length
        ? ['--scopes', resolved.config.extraScopes.join(',')]
        : []),
    ],
    { cwd: configDir, env: ghEnv(configDir), stdio: ['pipe', 'pipe', 'pipe'] },
  );
  flow.proc = proc;

  flow.expiryTimer = setTimeout(() => {
    if (flow.state !== 'pending' || flow.finalizing) return;
    flow.state = 'expired';
    flow.error = 'The one-time code expired. Start again to get a new code.';
    flow.code = null;
    killFlow(flow);
    wakeCodeWaiters(flow);
  }, CODE_LIFETIME_MS);
  flow.expiryTimer.unref?.();

  let enterSent = false;
  const onData = (chunk: Buffer) => {
    // Strip ANSI escapes defensively (NO_COLOR/TERM=dumb should suffice).
    const text = stripAnsiEscapes(chunk.toString('utf8'));
    flow.outputTail = (flow.outputTail + text).slice(-8_000);
    const parsed = parseDeviceFlowOutput(flow.outputTail);
    if (!flow.code && parsed.code) {
      flow.code = parsed.code;
      if (parsed.url) flow.url = parsed.url;
      wakeCodeWaiters(flow);
    }
    // Older gh waits for Enter before opening the browser/polling when
    // attached to a terminal; answer it so the flow proceeds headless.
    if (!enterSent && parsed.needsEnter) {
      enterSent = true;
      try {
        proc.stdin?.write('\n');
      } catch {
        // stdin already closed.
      }
    }
  };
  proc.stdout?.on('data', onData);
  proc.stderr?.on('data', onData);

  proc.once('error', (error: NodeJS.ErrnoException) => {
    if (flow.cancelled || flow.state !== 'pending') return;
    flow.state = 'error';
    flow.error =
      error.code === 'ENOENT' ? ghMissingMessage() : `Could not run GitHub CLI: ${error.message}`;
    flow.code = null;
    if (flow.expiryTimer) clearTimeout(flow.expiryTimer);
    wakeCodeWaiters(flow);
  });

  proc.once('exit', (exitCode) => {
    flow.proc = null;
    if (flow.cancelled) {
      wakeCodeWaiters(flow);
      return;
    }
    if (flow.state !== 'pending') {
      wakeCodeWaiters(flow);
      return;
    }
    if (exitCode === 0) {
      fireAndForget('finalize flow in github auth', finalizeFlow(userId, flow, configDir));
      return;
    }
    if (flow.expiryTimer) clearTimeout(flow.expiryTimer);
    const expired = Date.now() >= flow.expiresAt || /expired|timed?\s*out/i.test(flow.outputTail);
    flow.state = expired ? 'expired' : 'error';
    flow.error = expired
      ? 'The one-time code expired. Start again to get a new code.'
      : deviceFlowError(flow.outputTail, flow.hostname);
    flow.code = null;
    wakeCodeWaiters(flow);
  });

  await waitForCode(flow);
  if (flow.cancelled) return currentStatus(userId);
  if (flow.state === 'pending' && !flow.code) {
    // gh never printed a code (network stall, unexpected prompt, ...).
    flow.state = 'error';
    flow.error = 'Timed out waiting for GitHub to issue a one-time code. Try again.';
    killFlow(flow);
  }
  return flowStatus(flow);
}

async function waitForCode(flow: Flow): Promise<void> {
  if (flow.code || flow.state !== 'pending') return;
  await Promise.race([
    new Promise<void>((resolve) => flow.codeWaiters.push(resolve)),
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, CODE_WAIT_MS);
      timer.unref?.();
    }),
  ]);
}

function cancelFlow(userId: string) {
  const flow = flows.get(userId);
  if (!flow) return;
  flow.cancelled = true;
  if (flow.expiryTimer) clearTimeout(flow.expiryTimer);
  if (flow.pollTimer) clearTimeout(flow.pollTimer);
  flow.deviceCode = null;
  killFlow(flow);
  flows.delete(userId);
  wakeCodeWaiters(flow);
}

/** Setup guidance returned (fail-closed) when no client_id is configured. */
function oauthNotConfiguredMessage(hostname: string): string {
  return (
    `No GitHub OAuth app is configured on this Dockflow install. Register an OAuth app on ${hostname} ` +
    '(Settings → Developer settings → OAuth Apps), enable device flow on it, then set ' +
    'DOCKFLOW_GITHUB_OAUTH_CLIENT_ID to its public client ID in the server environment and restart. ' +
    'No client secret is needed. Until then, use the device-code or personal-access-token option.'
  );
}

/**
 * Poll the OAuth token endpoint until authorised, denied or expired.
 * Honours the server interval and `slow_down` (interval grows);
 * transient network errors keep polling until the code expires,
 * protocol errors end the flow. The device code never leaves here.
 */
function scheduleOauthPoll(userId: string, flow: Flow, clientId: string) {
  flow.pollTimer = setTimeout(() => {
    fireAndForget(
      'schedule oauth poll in github auth',
      (async () => {
        if (flow.cancelled || flow.state !== 'pending' || !flow.deviceCode) return;
        if (Date.now() >= flow.expiresAt) {
          flow.state = 'expired';
          flow.error = 'The one-time code expired. Start again to get a new code.';
          flow.code = null;
          flow.deviceCode = null;
          return;
        }
        let outcome: Awaited<ReturnType<typeof pollAccessToken>>;
        try {
          outcome = await pollAccessToken(oauthHttpPost, {
            hostname: flow.hostname,
            clientId,
            deviceCode: flow.deviceCode,
          });
        } catch {
          // Transient network failure: keep polling until expiry.
          scheduleOauthPoll(userId, flow, clientId);
          return;
        }
        if (flow.cancelled || flows.get(userId) !== flow) return;
        switch (outcome.kind) {
          case 'pending':
            scheduleOauthPoll(userId, flow, clientId);
            return;
          case 'slow-down':
            flow.pollIntervalMs = Math.max(
              flow.pollIntervalMs + 5_000,
              (outcome.intervalSeconds ?? 0) * 1000,
            );
            scheduleOauthPoll(userId, flow, clientId);
            return;
          case 'expired':
            flow.state = 'expired';
            flow.error = 'The one-time code expired. Start again to get a new code.';
            break;
          case 'denied':
            flow.state = 'error';
            flow.error = 'Authorisation was denied on GitHub. Start again to retry.';
            break;
          case 'error':
            flow.state = 'error';
            flow.error = outcome.message;
            break;
          case 'token': {
            flow.finalizing = true;
            try {
              const identity = await fetchIdentity(outcome.accessToken, flow.hostname);
              if (flow.cancelled || flows.get(userId) !== flow) return;
              await persistConnection(
                userId,
                outcome.accessToken,
                identity,
                flow.hostname,
                'oauth',
              );
              flow.state = 'connected';
              flow.login = identity.login;
              flow.avatarUrl = identity.avatarUrl;
              flow.scopes = identity.scopes ?? outcome.scopes;
              flow.error = null;
            } catch (error) {
              flow.state = 'error';
              flow.error = error instanceof Error ? error.message : 'Could not finish GitHub login';
            } finally {
              flow.finalizing = false;
            }
            break;
          }
        }
        flow.code = null;
        flow.deviceCode = null;
        if (flow.expiryTimer) clearTimeout(flow.expiryTimer);
      })(),
    );
  }, flow.pollIntervalMs);
  flow.pollTimer.unref?.();
}

async function doStartOauth(userId: string, hostname: string): Promise<GithubAuthStatus> {
  const existing = flows.get(userId);
  if (
    existing?.state === 'pending' &&
    existing.kind === 'oauth' &&
    existing.hostname === hostname
  ) {
    await waitForCode(existing);
    return flowStatus(existing);
  }
  if (existing?.state === 'pending') {
    cancelFlow(userId);
  }
  const resolved = oauthConfig();
  if ('error' in resolved) {
    return statusShape({ state: 'error', hostname, error: resolved.error });
  }
  if (!resolved.config.enabled) {
    return statusShape({
      state: 'error',
      hostname,
      error:
        'The GitHub OAuth app option is disabled on this host ' +
        '(DOCKFLOW_GITHUB_OAUTH=off). Use another GitHub sign-in option.',
    });
  }
  if (!resolved.config.clientId) {
    return statusShape({
      state: 'error',
      hostname,
      error: oauthNotConfiguredMessage(hostname),
    });
  }
  if (resolved.config.hostname && resolved.config.hostname !== hostname) {
    return statusShape({
      state: 'error',
      hostname,
      error:
        `This install's GitHub OAuth app is registered on ${resolved.config.hostname}, ` +
        `so it cannot authorise against ${hostname}. Connect to ${resolved.config.hostname} ` +
        'with the OAuth app, or use the device-code or personal-access-token option for this host.',
    });
  }
  const status = await currentStatus(userId);
  if (status.state === 'connected') return status;

  let issued: Awaited<ReturnType<typeof requestDeviceCode>>;
  try {
    issued = await requestDeviceCode(oauthHttpPost, {
      hostname,
      clientId: resolved.config.clientId,
      scopes: resolved.config.scopes,
    });
  } catch (error) {
    return statusShape({
      state: 'error',
      hostname,
      error: error instanceof Error ? error.message : 'Could not start GitHub OAuth login',
    });
  }

  const flow: Flow = {
    kind: 'oauth',
    hostname,
    proc: null,
    deviceCode: issued.deviceCode,
    pollTimer: null,
    pollIntervalMs: issued.intervalSeconds * 1000,
    state: 'pending',
    code: issued.userCode,
    url: issued.verificationUri,
    expiresAt: Date.now() + issued.expiresInSeconds * 1000,
    login: null,
    avatarUrl: null,
    scopes: null,
    error: null,
    outputTail: '',
    cancelled: false,
    finalizing: false,
    expiryTimer: null,
    codeWaiters: [],
  };
  flows.set(userId, flow);
  flow.expiryTimer = setTimeout(() => {
    if (flow.state !== 'pending' || flow.finalizing) return;
    flow.state = 'expired';
    flow.error = 'The one-time code expired. Start again to get a new code.';
    flow.code = null;
    flow.deviceCode = null;
    if (flow.pollTimer) clearTimeout(flow.pollTimer);
  }, issued.expiresInSeconds * 1000);
  flow.expiryTimer.unref?.();
  scheduleOauthPoll(userId, flow, resolved.config.clientId);
  return flowStatus(flow);
}

export const githubAuthRouter = t.router({
  /** Connection state for account menu / GitHub panel. */
  me: protectedProcedure.query(({ ctx }) => currentStatus(ctx.session.user.id)),

  /** Poll target while the connect dialog is open. */
  status: protectedProcedure.query(({ ctx }) => currentStatus(ctx.session.user.id)),

  /**
   * Start (or join) the device flow. Returns the pending one-time code,
   * or the already-connected state without spawning gh.
   */
  start: protectedProcedure
    .input(z.object({ hostname: z.string().trim().max(300).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      let hostname: string;
      try {
        const resolved = deviceFlowConfig();
        hostname = normalizeGithubHostname(
          input?.hostname ?? ('config' in resolved ? resolved.config.defaultHostname : undefined),
        );
      } catch (error) {
        return statusShape({
          state: 'error',
          error: error instanceof Error ? error.message : 'Invalid hostname',
        });
      }
      return startFlow(userId, 'device', () => doStart(userId, hostname));
    }),

  /**
   * Start (or join) the own-OAuth-app device flow over HTTPS with
   * the install's public client_id (no secret). Fails closed with
   * setup guidance when no OAuth app is configured on this host.
   */
  startOauth: protectedProcedure
    .input(z.object({ hostname: z.string().trim().max(300).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      let hostname: string;
      try {
        const resolved = deviceFlowConfig();
        hostname = normalizeGithubHostname(
          input?.hostname ?? ('config' in resolved ? resolved.config.defaultHostname : undefined),
        );
      } catch (error) {
        return statusShape({
          state: 'error',
          error: error instanceof Error ? error.message : 'Invalid hostname',
        });
      }
      return startFlow(userId, 'oauth', () => doStartOauth(userId, hostname));
    }),

  /**
   * Connect with a personal access token instead of the device flow:
   * shape-checked, confirmed against GET /user on the chosen host,
   * expiration-checked from GitHub's token-expiration header (an
   * already-expired token is refused, nothing stored; a live
   * expiration is returned as `tokenExpiresAt`), then stored
   * encrypted exactly like a device-flow token. The token itself
   * is never returned or logged.
   */
  connectPat: protectedProcedure
    .input(
      z.object({
        token: z.string().max(1024),
        hostname: z.string().trim().max(300).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      let hostname: string;
      let token: string;
      try {
        hostname = normalizeGithubHostname(input.hostname);
        token = normalizeGithubPat(input.token);
      } catch (error) {
        return statusShape({
          state: 'error',
          error: error instanceof Error ? error.message : 'Invalid token',
        });
      }
      let identity: GithubIdentity;
      try {
        identity = await fetchIdentity(token, hostname);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'GitHub rejected the token';
        return statusShape({
          state: 'error',
          hostname,
          error: /\b401\b|\b403\b/.test(message)
            ? `${hostname} rejected that token — check it has not expired and carries the scopes Dockflow needs.`
            : message,
        });
      }
      const scopeCheck = assessGithubPatScopes(token, identity.scopes);
      if (!scopeCheck.ok) {
        return statusShape({
          state: 'error',
          hostname,
          error: `That token is missing scopes Dockflow needs: ${scopeCheck.missing.join(', ')}. Create a token with those scopes, or use a fine-grained token, then connect again — nothing was stored.`,
        });
      }
      const expiration = assessGithubPatExpiration(identity.tokenExpiration, new Date());
      if (expiration.kind === 'expires' && expiration.expired) {
        return statusShape({
          state: 'error',
          hostname,
          error: `That token expired on ${expiration.expiresAt.slice(0, 10)} — create a new personal access token on ${hostname}, then connect again. Nothing was stored.`,
        });
      }
      cancelFlow(userId);
      await persistConnection(userId, token, identity, hostname, 'pat');
      return statusShape({
        state: 'connected',
        login: identity.login,
        avatarUrl: identity.avatarUrl,
        scopes: identity.scopes,
        authMethod: 'pat',
        tokenExpiresAt: expiration.expiresAt,
        hostname,
      });
    }),

  /** Cancel a pending flow (kills the gh process / stops OAuth polling). */
  cancel: protectedProcedure.mutation(async ({ ctx }) => {
    cancelFlow(ctx.session.user.id);
    return currentStatus(ctx.session.user.id);
  }),

  /**
   * Disconnect: best-effort `gh auth logout` (removes gh's local config;
   * GitHub-side revocation still happens at
   * https://github.com/settings/applications), then delete the config
   * dir and the stored encrypted token.
   */
  disconnect: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const inFlight = startLocks.get(userId);
    if (inFlight)
      await inFlight.promise.catch((error: unknown) => {
        ignoreCaughtError(
          'disconnect in github auth',
          error,
          'the original caller owns this failure; this only waits for settlement',
        );
      });
    const row = await getConnectionRow(userId);
    const flow = flows.get(userId);
    const login = row?.login ?? flow?.login ?? null;
    cancelFlow(userId);

    const configDir = configDirFor(userId);
    // gh only holds a token for the device-flow option; OAuth/PAT
    // connections never touched its config.
    if ((row?.authMethod ?? 'device') === 'device' && (await ghAvailable())) {
      const args = [
        'auth',
        'logout',
        '--hostname',
        normalizeGithubHostname(row?.hostname ?? flow?.hostname),
      ];
      if (login) args.push('--user', login);
      await runGh(args, configDir).catch((error: unknown) => {
        ignoreCaughtError(
          'disconnect in github auth',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
    }
    await rm(configDir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'disconnect in github auth',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    try {
      const db = requireDb();
      await db.delete(githubConnections).where(eq(githubConnections.userId, userId));
    } catch {
      // Table not pushed / DB unavailable: nothing stored to delete.
    }
    return statusShape({ state: 'not-connected' });
  }),
});
