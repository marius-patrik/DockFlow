import { createHash } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { resolveGithubStoredHostname } from '@dockflow/client/lib/resolve-github-stored-hostname';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  GITHUB_DOTCOM,
  githubApiBaseUrl,
  normalizeGithubHostname,
} from '@dockflow/lib/github-enterprise';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { githubConnections } from './db/github-auth-schema';
import { decryptPassword, encryptPassword } from './db-drivers';
import { fetchUpstream } from './fetch-upstream';
import type { OauthHttpPost } from './github-oauth/oauth-http';
import { pollAccessToken } from './github-oauth/poll-access-token';
import { requestDeviceCode } from './github-oauth/request-device-code';
import { type GithubOauthConfig, resolveOauthConfig } from './github-oauth/resolve-oauth-config';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';

/**
 * GitHub login: OAuth only (Patrik, 2026-12-31). The gh CLI device
 * flow and personal-access-token login implementations were removed;
 * legacy stored connections keep working until disconnect, which
 * deletes the stored token and any legacy per-user gh config dir.
 *
 * OAuth app (`startOauth`): device-code UX over plain HTTPS with a
 * registered OAuth app — public client_id only, no secret anywhere
 * (resolve-oauth-config.ts; repo-default client_id for github.com,
 * env overrides, `DOCKFLOW_GITHUB_OAUTH=off` disables). The server
 * requests the code, polls honouring interval/slow_down until
 * expiry, confirms identity and stores the token encrypted with
 * authMethod 'oauth'. Status reports `oauthConfigured` so the
 * client can show honest setup guidance when no client_id applies
 * on the host. The token is never sent to the client or logged.
 */

const ROOT = process.cwd();
const GH_HOSTNAME = GITHUB_DOTCOM;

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
  /**
   * Own OAuth app option is configured on this host (public
   * client_id present and not disabled); false = show setup guidance.
   */
  oauthConfigured: boolean;
  /** Host allows the own-OAuth-app option (DOCKFLOW_GITHUB_OAUTH). */
  oauthEnabled: boolean;
  /** Host the OAuth app is registered on, when bound by config. */
  oauthHostname: string | null;
  /** How the stored token was obtained (legacy device/pat rows included); null when not connected. */
  authMethod: 'device' | 'pat' | 'oauth' | null;
  /** Connected (or connecting) host: github.com or GHES hostname. */
  hostname: string;
}

interface Flow {
  hostname: string;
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
  cancelled: boolean;
  finalizing: boolean;
  expiryTimer: ReturnType<typeof setTimeout> | null;
}

/** One OAuth flow (or its tombstone) per user. */
const flows = new Map<string, Flow>();
/** Serialises concurrent start calls per user onto one flow. */
const startLocks = new Map<string, { promise: Promise<GithubAuthStatus> }>();

/** Serialise concurrent OAuth starts per user onto one flow. */
async function startFlow(
  userId: string,
  run: () => Promise<GithubAuthStatus>,
): Promise<GithubAuthStatus> {
  const inFlight = startLocks.get(userId);
  if (inFlight) return inFlight.promise;
  const promise = run().finally(() => {
    if (startLocks.get(userId)?.promise === promise) startLocks.delete(userId);
  });
  startLocks.set(userId, { promise });
  return promise;
}

/** Own-OAuth-app host configuration, or the error naming the variable. */
function oauthConfig(): { config: GithubOauthConfig } | { error: string } {
  try {
    return { config: resolveOauthConfig() };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** Legacy per-user gh config dir under data/gh/, deleted on disconnect. */
function legacyGhConfigDirFor(userId: string): string {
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
  return {
    id: data.id,
    login: data.login,
    avatarUrl: data.avatar_url ?? null,
    scopes: scopes || null,
  };
}

async function persistConnection(
  userId: string,
  token: string,
  identity: GithubIdentity,
  hostname: string,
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
    authMethod: 'oauth',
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

async function statusShape(
  partial: Partial<GithubAuthStatus> & Pick<GithubAuthStatus, 'state'>,
): Promise<GithubAuthStatus> {
  const oauth = oauthConfig();
  return {
    login: null,
    avatarUrl: null,
    scopes: null,
    code: null,
    url: null,
    expiresAt: null,
    error: null,
    oauthConfigured: 'config' in oauth && oauth.config.enabled && oauth.config.clientId !== null,
    oauthEnabled: 'config' in oauth && oauth.config.enabled,
    oauthHostname: 'config' in oauth ? oauth.config.hostname : null,
    authMethod: null,
    hostname: 'config' in oauth ? oauth.config.defaultHostname : GH_HOSTNAME,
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
    authMethod: 'oauth',
    hostname: flow.hostname,
  });
}

/**
 * Stored-token validity cache. A stored row alone is not proof of a
 * working connection: OAuth tokens can expire or be revoked, and
 * reporting `connected` then makes every GitHub query fail with a
 * raw 401 instead of offering re-authorisation. Validate against
 * /user, cached briefly so status polling does not hammer GitHub.
 * Only a definite 401 marks the connection expired; transient
 * failures keep the last known state.
 */
const validityCache = new Map<string, { checkedAt: number; valid: boolean }>();
const VALIDITY_TTL_MS = 60_000;

async function storedTokenValid(
  userId: string,
  token: string,
  hostname: string,
  updatedAt: Date,
): Promise<boolean> {
  const key = `${userId}:${updatedAt.getTime()}`;
  const cached = validityCache.get(key);
  if (cached && Date.now() - cached.checkedAt < VALIDITY_TTL_MS) return cached.valid;
  let valid = true;
  try {
    await fetchIdentity(token, hostname);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/\b401\b/.test(message)) valid = false;
  }
  validityCache.set(key, { checkedAt: Date.now(), valid });
  return valid;
}

/** Current connection state: pending flow > stored/adopted > tombstone. */
async function currentStatus(userId: string): Promise<GithubAuthStatus> {
  const flow = flows.get(userId);
  if (flow?.state === 'pending') return flowStatus(flow);

  const row = await getConnectionRow(userId);
  if (row) {
    // Same fail-closed rule as getStoredGitHubConnection: a blank or
    // invalid persisted hostname never reports connected to
    // github.com; fall through to not-connected instead.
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
      const authMethod =
        row.authMethod === 'pat' || row.authMethod === 'oauth' ? row.authMethod : 'device';
      let valid = true;
      try {
        valid = await storedTokenValid(
          userId,
          decryptPassword(row.tokenEncrypted),
          hostname,
          row.updatedAt,
        );
      } catch (error) {
        ignoreCaughtError(
          'current status stored token validity in github auth',
          error,
          'an undecryptable stored token cannot authenticate; status reports expired so the user reconnects',
        );
        valid = false;
      }
      if (!valid) {
        return statusShape({
          state: 'expired',
          login: row.login,
          avatarUrl: row.avatarUrl,
          scopes: row.scopes,
          error: 'GitHub authorization expired or was revoked. Reconnect GitHub to continue.',
          authMethod,
          hostname,
        });
      }
      return statusShape({
        state: 'connected',
        login: row.login,
        avatarUrl: row.avatarUrl,
        scopes: row.scopes,
        authMethod,
        hostname,
      });
    }
  }
  if (flow) return flowStatus(flow);
  return statusShape({ state: 'not-connected' });
}

function cancelFlow(userId: string) {
  const flow = flows.get(userId);
  if (!flow) return;
  flow.cancelled = true;
  if (flow.expiryTimer) clearTimeout(flow.expiryTimer);
  if (flow.pollTimer) clearTimeout(flow.pollTimer);
  flow.deviceCode = null;
  flows.delete(userId);
}

/** Setup guidance returned (fail-closed) when no client_id is configured. */
function oauthNotConfiguredMessage(hostname: string): string {
  return (
    `No GitHub OAuth app is configured on this Dockflow install. Register an OAuth app on ${hostname} ` +
    '(Settings → Developer settings → OAuth Apps), enable device flow on it, then set ' +
    'DOCKFLOW_GITHUB_OAUTH_CLIENT_ID to its public client ID in the server environment and restart. ' +
    'No client secret is needed.'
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
              await persistConnection(userId, outcome.accessToken, identity, flow.hostname);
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
  if (existing?.state === 'pending' && existing.hostname === hostname) {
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
        'The GitHub OAuth app option is disabled on this host ' + '(DOCKFLOW_GITHUB_OAUTH=off).',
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
        'with the OAuth app.',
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
    hostname,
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
    cancelled: false,
    finalizing: false,
    expiryTimer: null,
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
   * Start (or join) the OAuth device flow over HTTPS with the
   * install's public client_id (no secret). Fails closed with
   * setup guidance when no OAuth app is configured on this host.
   */
  startOauth: protectedProcedure
    .input(z.object({ hostname: z.string().trim().max(300).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      let hostname: string;
      try {
        const resolved = oauthConfig();
        hostname = normalizeGithubHostname(
          input?.hostname ?? ('config' in resolved ? resolved.config.defaultHostname : undefined),
        );
      } catch (error) {
        return statusShape({
          state: 'error',
          error: error instanceof Error ? error.message : 'Invalid hostname',
        });
      }
      return startFlow(userId, () => doStartOauth(userId, hostname));
    }),

  /** Cancel a pending OAuth flow (stops polling). */
  cancel: protectedProcedure.mutation(async ({ ctx }) => {
    cancelFlow(ctx.session.user.id);
    return currentStatus(ctx.session.user.id);
  }),

  /**
   * Disconnect: delete the stored encrypted token and any legacy
   * per-user gh config dir. GitHub-side revocation happens at
   * https://github.com/settings/applications.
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
    cancelFlow(userId);
    await rm(legacyGhConfigDirFor(userId), { recursive: true, force: true }).catch(
      (error: unknown) => {
        ignoreCaughtError(
          'disconnect in github auth',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      },
    );
    try {
      const db = requireDb();
      await db.delete(githubConnections).where(eq(githubConnections.userId, userId));
    } catch {
      // Table not pushed / DB unavailable: nothing stored to delete.
    }
    return statusShape({ state: 'not-connected' });
  }),
});
