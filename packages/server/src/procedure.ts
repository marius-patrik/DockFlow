import { getDb } from '@dockflow/client/db/index';
import { runWithRlsContext } from '@dockflow/client/db/run-with-rls-context';
import { initTRPC, TRPCError } from '@trpc/server';
import type { Session } from './auth';
import { createIdempotencyStore } from './create-idempotency-store';
import { fetchUpstream } from './fetch-upstream';
import { getAuth } from './get-auth';
import { hashIdempotentProcedureRequest } from './hash-idempotent-procedure-request';
import {
  IdempotencyConflictError,
  IdempotencyInProgressError,
  IdempotencyReplayUnavailableError,
} from './idempotency';
import { idempotencyRefusalReason } from './idempotency-refusal-reason';
import { mapDbError } from './map-db-error';
import { requireHostAccess } from './require-host-access';
import { runIdempotent } from './run-idempotent';

export interface Context {
  session: Session | null;
  headers: Headers;
  /**
   * Caller-supplied idempotency key for one mutation (database
   * contracts §8): set from the `Idempotency-Key` header on the tRPC
   * HTTP surface only. MCP calls carry `_idempotencyKey` instead and
   * are claimed in `mcp/call-tool.ts`, so a key is never claimed
   * twice for one call.
   */
  idempotencyKey?: string | null;
  /**
   * Correlation id for logs and audit/outbox rows (database.md
   * §21): resolved once at the HTTP boundary by
   * `resolveRequestId` (`request-id.ts`) — a valid caller
   * `x-request-id` is kept, anything else is replaced with a
   * minted id, so the value is always safe to log and store.
   */
  requestId?: string;
}

export const t = initTRPC.context<Context>().meta<{ hostAccess?: boolean }>().create();

/**
 * Unauthenticated procedures. An idempotency key names one account's
 * mutation, so a key on a public procedure can never be honoured:
 * refuse it by name instead of silently ignoring it (fail-closed,
 * database contracts §8). MCP tool calls carry no header key in
 * their context — `_idempotencyKey` is claimed in `mcp/call-tool.ts`
 * and secret-bearing paths are refused there — so this only fires
 * on the tRPC HTTP surface.
 */
export const publicProcedure = t.procedure.use(({ ctx, next, path }) => {
  if (ctx.idempotencyKey !== undefined && ctx.idempotencyKey !== null) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Idempotency-Key is not accepted on ${path}: keys claim a signed-in account's mutation`,
    });
  }
  return next({ ctx });
});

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
    const session = ctx.session;
    if (!session) {
      throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' });
    }
    // RLS principal (database.md §15): the verified session user is
    // the ambient context for everything downstream — idempotency,
    // host-access, the procedure body and every helper it calls —
    // and the pool stamps it transaction-locally on every
    // statement, so every tenant writer runs under the GUCs with
    // no per-writer wiring. MCP tool calls enter through the same
    // middleware with their actor's session.
    return runWithRlsContext({ userId: session.user.id }, () =>
      next({
        ctx: {
          session,
          headers: ctx.headers,
          idempotencyKey: ctx.idempotencyKey,
          requestId: ctx.requestId,
        },
      }),
    );
  })
  .use(async ({ ctx, next, path, type, meta, getRawInput }) => {
    // Idempotency (database contracts §8): every protected mutation
    // accepts an Idempotency-Key; the first call executes and stores
    // its response, an identical replay returns the stored response
    // without re-executing, and key reuse for a different request is
    // a CONFLICT. No key = ordinary execution, unchanged.
    const key = ctx.idempotencyKey?.trim();
    if (!key) {
      // A present-but-blank header is a caller error, never a
      // silently unclaimed mutation (fail-closed).
      if (ctx.idempotencyKey !== undefined && ctx.idempotencyKey !== null) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Idempotency-Key must not be empty',
        });
      }
      return next({ ctx });
    }
    if (type !== 'mutation') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Idempotency-Key is only accepted on mutations',
      });
    }
    const refusal = idempotencyRefusalReason(path);
    if (refusal) throw new TRPCError({ code: 'BAD_REQUEST', message: refusal });
    // A replay returns without running downstream middleware, so the
    // host-access gate is re-checked here before any replay.
    if (meta?.hostAccess) await requireHostAccess(ctx.session.user.id);
    const input = await getRawInput();
    try {
      const db = requireDb();
      const run = await runIdempotent(
        createIdempotencyStore(db),
        {
          // Workspace scope for the claim: the actor's personal
          // workspace until an active-workspace context exists.
          workspaceId: await ensurePersonalWorkspaceId(db, ctx.session.user.id),
          actorId: ctx.session.user.id,
          key,
          requestHash: hashIdempotentProcedureRequest(path, input),
        },
        async () => {
          const result = await next({ ctx });
          if (!result.ok) throw result.error;
          return result.data;
        },
      );
      // Replay result in tRPC's middleware-result shape (the marker
      // symbol is internal to tRPC; callers read ok/data/ctx).
      return { ok: true, data: run.result, ctx } as unknown as Awaited<ReturnType<typeof next>>;
    } catch (error) {
      if (
        error instanceof IdempotencyConflictError ||
        error instanceof IdempotencyInProgressError ||
        error instanceof IdempotencyReplayUnavailableError
      ) {
        throw new TRPCError({ code: 'CONFLICT', message: error.message, cause: error });
      }
      if (error instanceof Error && error.message.startsWith('idempotency:')) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: error.message, cause: error });
      }
      throw error;
    }
  });

/**
 * Signed-in + host access (.agents/notes/plans/host-access.md): terminal,
 * files, git, database writes, ACP and destructive MCP tools sit
 * behind this. The flag is read fresh from Postgres per call.
 */
export const hostProcedure = protectedProcedure
  .meta({ hostAccess: true })
  .use(async ({ ctx, next }) => {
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
