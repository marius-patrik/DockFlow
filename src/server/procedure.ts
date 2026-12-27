import { initTRPC, TRPCError } from '@trpc/server';
import { getDb } from '../db';
import { auth, type Session } from './auth';

export interface Context {
  session: Session | null;
  headers: Headers;
}

export const t = initTRPC.context<Context>().create();

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' });
  }
  return next({ ctx: { session: ctx.session, headers: ctx.headers } });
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
  const accounts = await auth.api.listUserAccounts({ headers });
  const account = accounts.find((entry) => entry.providerId === providerId);
  if (!account) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: `${providerId} is not linked to your account`,
    });
  }
  const token = await auth.api.getAccessToken({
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
  const response = await fetch(url, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: 'application/json',
      'user-agent': 'Dockflow',
    },
  });
  if (!response.ok) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Provider API returned ${response.status}`,
    });
  }
  return (await response.json()) as T;
}
