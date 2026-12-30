import type { PoolConfig } from 'pg';

/**
 * App pool configuration (database.md §16 pooling, §13 timestamps,
 * §21 observability). Bounded pool, fail-fast acquisition and
 * server-side timeouts so one stuck query cannot pin a connection.
 * Sessions run in UTC via startup parameters — behind PgBouncer
 * transaction pooling that needs `ignore_startup_parameters=options`
 * (or `track_extra_parameters`) on the pooler, and session state
 * stays `SET LOCAL`-only (see database-design.md). The slow-query
 * log threshold (`DATABASE_SLOW_QUERY_LOG_MS`, default 1000; -1
 * disables) is a superuser-only GUC: a non-owner app role cannot set
 * it at connect time (the pool would fail to connect at all), so it
 * is applied as a role setting by provisioning (`db:roles` /
 * rls-enforcement-sql) and only resolved here for that path.
 */
export interface ResolvedPoolConfig {
  pool: PoolConfig;
  mode: 'direct' | 'pgbouncer-transaction';
  max: number;
  slowLogMs: number;
}

function envInt(env: Record<string, string | undefined>, name: string, fallback: number): number {
  const parsed = Number.parseInt(env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function resolvePoolConfig(
  env: Record<string, string | undefined>,
  connectionString: string,
): ResolvedPoolConfig {
  const max = envInt(env, 'DATABASE_POOL_MAX', 10);
  const slowLogRaw = Number.parseInt(env.DATABASE_SLOW_QUERY_LOG_MS ?? '', 10);
  const slowLogMs = Number.isFinite(slowLogRaw) ? slowLogRaw : 1000;
  const mode =
    env.DATABASE_POOL_MODE?.trim() === 'pgbouncer-transaction' ? 'pgbouncer-transaction' : 'direct';
  return {
    mode,
    max,
    slowLogMs,
    pool: {
      connectionString,
      max,
      idleTimeoutMillis: envInt(env, 'DATABASE_POOL_IDLE_MS', 30_000),
      connectionTimeoutMillis: envInt(env, 'DATABASE_POOL_CONNECT_MS', 5_000),
      application_name: env.DATABASE_APPLICATION_NAME?.trim() || 'dockflow-app',
      statement_timeout: envInt(env, 'DATABASE_STATEMENT_TIMEOUT_MS', 30_000),
      idle_in_transaction_session_timeout: envInt(env, 'DATABASE_IDLE_TX_TIMEOUT_MS', 60_000),
      options: '-c TimeZone=UTC -c search_path=app,auth,system,public,pg_temp',
    },
  };
}
