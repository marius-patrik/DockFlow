import { getDb } from '@dockflow/client/db/index';
import { initTRPC, TRPCError } from '@trpc/server';
import { getAuth, type Session } from './auth';
import { fetchUpstream } from './fetch-upstream';
import { requireHostAccess } from './host-access';
import { mapDbError } from './map-db-error';

export interface Context {
  session: Session | null;
  headers: Headers;
}

export const t = initTRPC.context<Context>().create();

export const protectedProcedure = t.procedure
  .use(async ({ next }) => {
    // SQLSTATE + constraint-name mapping (database.md §14): known
    // Postgres integrity errors become typed API errors instead of
    // leaking driver messages as 500s; everything else rethrows.
    try {
      return await next();
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      const mapped = mapDbError(error);
      if (!mapped) throw error;
      throw new TRPCError({
        code: mapped.code,
        message: mapped.constraint ? `${mapped.message} (${mapped.constraint})` : mapped.message,
        cause: error,
      });
    }
  })
  .use(({ ctx, next }) => {
    if (!ctx.session) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' });
    }
    return next({ ctx: { session: ctx.session, headers: ctx.headers } });
  });

/**
 * Signed-in + host access (.agents/notes/plans/host-access.md): terminal,
 * files, git, database writes, ACP and destructive MCP tools sit
 * behind this. The flag is read fresh from Postgres per call.
 */
export const hostProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  await requireHostAccess(ctx.session.user.id);
  return next({ ctx });
});

export function requireDb() {
  const db = getDb();
  if (!db) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'DATABASE_URL is not configured',
    });
  }
  return db;
}

/**
 * Resolve a fresh OAuth access token for a linked provider account.
 * Better Auth stores the tokens from sign-in/link and refreshes them
 * (Google/GitHub refresh tokens) when they have expired.
 */
export async function providerAccessToken(headers: Headers, providerId: string): Promise<string> {
  const accounts = await getAuth().api.listUserAccounts({ headers });
  const account = accounts.find((entry) => entry.providerId === providerId);
  if (!account) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: `${providerId} is not linked to your account`,
    });
  }
  const token = await getAuth().api.getAccessToken({
    body: { accountId: account.id },
    headers,
  });
  if (!token.accessToken) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: `No ${providerId} access token available; re-link the account`,
    });
  }
  return token.accessToken;
}

export async function providerFetch<T>(url: string, accessToken: string): Promise<T> {
  // Shared fetcher: SSRF-checked hops, Authorization stripped if a
  // redirect leaves the provider origin, body capped while streaming.
  const result = await fetchUpstream(url, {
    headers: [
      ['authorization', `Bearer ${accessToken}`],
      ['accept', 'application/json'],
      ['user-agent', 'Dockflow'],
    ],
    maxBytes: 16 * 1024 * 1024,
    timeoutMs: 30_000,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Provider API returned ${result.status}`,
    });
  }
  return JSON.parse(Buffer.from(result.body).toString('utf8')) as T;
}
