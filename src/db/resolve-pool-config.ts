import type { PoolConfig } from 'pg';

/**
 * App pool configuration (database.md §16 pooling, §13 timestamps,
 * §21 observability). Bounded pool, fail-fast acquisition and
 * server-side timeouts so one stuck query cannot pin a connection.
 * Sessions run in UTC and log statements slower than
 * `DATABASE_SLOW_QUERY_LOG_MS` (default 1000; -1 disables) via
 * startup parameters — behind PgBouncer transaction pooling those
 * parameters need `ignore_startup_parameters=options` (or
 * `track_extra_parameters`) on the pooler, and session state stays
 * `SET LOCAL`-only (see database-design.md).
 */
export interface ResolvedPoolConfig {
  pool: PoolConfig;
  mode: 'direct' | 'pgbouncer-transaction';
  max: number;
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
    env.DATABASE_POOL_MODE?.trim() === 'pgbouncer-transaction'
      ? 'pgbouncer-transaction'
      : 'direct';
  return {
    mode,
    max,
    pool: {
      connectionString,
      max,
      idleTimeoutMillis: envInt(env, 'DATABASE_POOL_IDLE_MS', 30_000),
      connectionTimeoutMillis: envInt(env, 'DATABASE_POOL_CONNECT_MS', 5_000),
      application_name: env.DATABASE_APPLICATION_NAME?.trim() || 'dockflow-app',
      statement_timeout: envInt(env, 'DATABASE_STATEMENT_TIMEOUT_MS', 30_000),
      idle_in_transaction_session_timeout: envInt(env, 'DATABASE_IDLE_TX_TIMEOUT_MS', 60_000),
      options: `-c TimeZone=UTC -c log_min_duration_statement=${slowLogMs}`,
    },
  };
}
