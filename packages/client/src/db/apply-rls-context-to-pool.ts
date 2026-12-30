import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import type { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { currentRlsContext } from './current-rls-context';
import type { NormalizedRlsContext } from './rls-context';
import {
  APP_SHARE_TOKEN_HASH_GUC,
  APP_SYSTEM_ACTOR_GUC,
  APP_USER_ID_GUC,
  APP_WORKSPACE_ID_GUC,
} from './workspace-schema';

/**
 * Stamp the ambient RLS context (`rls-context.ts`) onto every
 * statement this pool runs, transaction-locally, so no tenant
 * writer can forget the GUC wiring (database.md §15):
 *
 * - `pool.query` (every single-statement Drizzle read/write): when
 *   a context is ambient, the statement runs on a checked-out
 *   client inside `begin; select set_config(..., true); …; commit`
 *   — `is_local = true` dies with the transaction, so a pooled
 *   connection can never leak one user's principal into the next
 *   request. A statement error rolls back and rethrows unchanged.
 * - `pool.connect` (Drizzle transactions): the client's `begin`
 *   is extended with the same `set_config` in one round trip, so
 *   the whole transaction carries the context; explicit
 *   `withWorkspace`/`withSystemActor`/`setRlsContext` calls inside
 *   override it. A bare statement on a checked-out client outside
 *   a transaction gets the same wrap as `pool.query`.
 * - No ambient context (auth, setup, migrations, health): the
 *   pool behaves exactly as before. Those paths write no tenant
 *   rows as a user; background tenant work establishes its own
 *   context (outbox relay, maintenance) or runs on the raw pool
 *   (`getPool`, panel/observability — deliberately unwrapped, the
 *   panel role must never inherit a user principal).
 *
 * `begin`/`commit`/`rollback`/savepoint statements issued through
 * `pool.query` pass through untouched: transaction control belongs
 * on a checked-out client, and wrapping it would commit someone
 * else's transaction. Begin+set_config ride one simple-query
 * string (values single-quote-escaped; workspace id is validated
 * uuid, system flag is a constant), so a wrapped statement costs
 * two extra local round trips, not three.
 */

type QueryArgs = [unknown, ...unknown[]];
type QueryCallback = (error: Error | undefined, result?: QueryResult<QueryResultRow>) => void;

const TX_CONTROL_RE =
  /^\s*(begin|commit|rollback|end|savepoint|release\s+savepoint|start\s+transaction)\b/i;
const BEGIN_RE = /^\s*(begin|start\s+transaction)\b/i;
// `rollback to savepoint` stays inside the transaction.
const END_RE = /^\s*(commit|end|rollback(?!\s+to\b))\b/i;

function literal(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function setConfigSql(context: NormalizedRlsContext): string {
  const parts: string[] = [];
  if (context.userId) {
    parts.push(`set_config(${literal(APP_USER_ID_GUC)}, ${literal(context.userId)}, true)`);
  }
  if (context.workspaceId) {
    parts.push(
      `set_config(${literal(APP_WORKSPACE_ID_GUC)}, ${literal(context.workspaceId)}, true)`,
    );
  }
  if (context.systemActor) {
    parts.push(`set_config(${literal(APP_SYSTEM_ACTOR_GUC)}, 'on', true)`);
  }
  if (context.shareTokenHash) {
    parts.push(
      `set_config(${literal(APP_SHARE_TOKEN_HASH_GUC)}, ${literal(context.shareTokenHash)}, true)`,
    );
  }
  return `select ${parts.join(', ')}`;
}

function queryText(args: QueryArgs): string {
  const first = args[0];
  if (typeof first === 'string') return first;
  if (first !== null && typeof first === 'object' && 'text' in first) {
    const text = (first as { text?: unknown }).text;
    if (typeof text === 'string') return text;
  }
  return '';
}

function splitCallback(args: QueryArgs): { rest: QueryArgs; callback?: QueryCallback } {
  const last = args[args.length - 1];
  if (typeof last === 'function') {
    return { rest: args.slice(0, -1) as QueryArgs, callback: last as QueryCallback };
  }
  return { rest: args };
}

function deliver(
  promise: Promise<QueryResult<QueryResultRow>>,
  callback?: QueryCallback,
): Promise<QueryResult<QueryResultRow>> {
  if (!callback) return promise;
  // Statement errors reach the callback; fireAndForget only
  // surfaces a callback that itself throws.
  fireAndForget(
    'deliver RLS-wrapped query result to callback',
    promise.then(
      (result) => callback(undefined, result),
      (error: Error) => callback(error),
    ),
  );
  // pg returns undefined in callback form; callers using callbacks
  // never await the return value.
  return undefined as unknown as Promise<QueryResult<QueryResultRow>>;
}

export function applyRlsContextToPool(pool: Pool): Pool {
  const originalQuery = pool.query.bind(pool) as (
    ...args: QueryArgs
  ) => Promise<QueryResult<QueryResultRow>>;
  const originalConnect = pool.connect.bind(pool) as (
    callback?: (error: Error | undefined, client?: PoolClient, done?: () => void) => void,
  ) => Promise<PoolClient>;
  const wrappedClients = new WeakSet<PoolClient>();

  async function runWrapped(
    rawQuery: (...args: QueryArgs) => Promise<QueryResult<QueryResultRow>>,
    context: NormalizedRlsContext,
    args: QueryArgs,
  ): Promise<QueryResult<QueryResultRow>> {
    await rawQuery(`begin; ${setConfigSql(context)}`);
    try {
      const result = await rawQuery(...args);
      await rawQuery('commit');
      return result;
    } catch (error) {
      await rawQuery('rollback').catch(() => {
        // Rollback is best-effort cleanup; the statement error above is the one that propagates.
      });
      throw error;
    }
  }

  function wrapClient(client: PoolClient): PoolClient {
    if (wrappedClients.has(client)) return client;
    wrappedClients.add(client);
    const rawQuery = client.query.bind(client) as (
      ...args: QueryArgs
    ) => Promise<QueryResult<QueryResultRow>>;
    let inTransaction = false;
    const rawRelease = client.release.bind(client);
    client.release = ((error?: Error | boolean) => {
      // A client returned mid-transaction must not carry stale
      // transaction state into its next checkout.
      inTransaction = false;
      rawRelease(error);
    }) as PoolClient['release'];
    client.query = ((...args: QueryArgs) => {
      const { rest, callback } = splitCallback(args);
      const text = queryText(rest);
      const context = currentRlsContext();
      const run = async (): Promise<QueryResult<QueryResultRow>> => {
        if (BEGIN_RE.test(text)) {
          const result =
            context && !inTransaction
              ? await rawQuery(`${text.replace(/;\s*$/, '')}; ${setConfigSql(context)}`)
              : await rawQuery(...rest);
          inTransaction = true;
          return result;
        }
        if (END_RE.test(text)) {
          try {
            return await rawQuery(...rest);
          } finally {
            inTransaction = false;
          }
        }
        if (context && !inTransaction && !TX_CONTROL_RE.test(text)) {
          return runWrapped(rawQuery, context, rest);
        }
        return rawQuery(...rest);
      };
      return deliver(run(), callback);
    }) as PoolClient['query'];
    return client;
  }

  pool.query = ((...args: QueryArgs) => {
    const { rest, callback } = splitCallback(args);
    const context = currentRlsContext();
    if (!context || TX_CONTROL_RE.test(queryText(rest))) {
      return deliver(originalQuery(...rest), callback);
    }
    const run = async (): Promise<QueryResult<QueryResultRow>> => {
      const client = wrapClient(await originalConnect());
      const rawQuery = client.query.bind(client) as (
        ...queryArgs: QueryArgs
      ) => Promise<QueryResult<QueryResultRow>>;
      // The wrapped client query would re-wrap; go through the
      // transaction path instead: begin (stamps context), the
      // statement, commit — same client, transaction-local GUCs.
      try {
        await rawQuery('begin');
        try {
          const result = await rawQuery(...rest);
          await rawQuery('commit');
          return result;
        } catch (error) {
          await rawQuery('rollback').catch(() => {
            // Rollback is best-effort cleanup; the statement error above is the one that propagates.
          });
          throw error;
        }
      } finally {
        client.release();
      }
    };
    return deliver(run(), callback);
  }) as Pool['query'];

  pool.connect = ((callback?: Parameters<Pool['connect']>[0]) => {
    if (callback) {
      // Connect errors reach the callback; fireAndForget only
      // surfaces a callback that itself throws.
      fireAndForget(
        'deliver RLS-wrapped pool client to callback',
        originalConnect((error, client, done) => {
          if (client) wrapClient(client);
          (callback as (error: Error | undefined, client?: PoolClient, done?: () => void) => void)(
            error,
            client,
            done,
          );
        }),
      );
      return undefined as unknown as Promise<PoolClient>;
    }
    return originalConnect().then(wrapClient);
  }) as Pool['connect'];

  return pool;
}
