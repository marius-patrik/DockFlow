/**
 * PostgreSQL server flags for DB observability (database.md §21),
 * shared by every shipped deployment route so they cannot drift:
 * `docker-compose.yml` passes the same settings as `postgres -c`
 * arguments (parity pinned by
 * `.dev/tests/unit/db-observability-preload.test.ts`) and the
 * embedded cluster (`.dev/scripts/db-embedded.ts`) passes these as
 * `postgresFlags`. An external/managed Postgres needs the same
 * `shared_preload_libraries` from its operator; `db.observability`
 * alerts when `pg_stat_statements` is absent there.
 *
 * `pg_stat_statements` ranks statements by total exec time in
 * `db.observability`; sampled `auto_explain` logs plans for slow
 * statements with parameter values never logged
 * (`log_parameter_max_length=0`), and `log_min_duration_statement`
 * keeps the slow log on the same threshold. The threshold follows
 * `DATABASE_SLOW_QUERY_LOG_MS` (the app-session setting in
 * `resolve-pool-config.ts`); -1 disables slow logging there and
 * here.
 */
export function observabilityPostgresFlags(slowQueryLogMs: number = 1000): string[] {
  const slowMs = Number.isFinite(slowQueryLogMs) ? Math.trunc(slowQueryLogMs) : 1000;
  return [
    '-c',
    'shared_preload_libraries=pg_stat_statements,auto_explain',
    '-c',
    'pg_stat_statements.track=all',
    '-c',
    `auto_explain.log_min_duration=${slowMs}`,
    '-c',
    'auto_explain.log_analyze=off',
    '-c',
    'auto_explain.log_timing=off',
    '-c',
    'auto_explain.log_buffers=off',
    '-c',
    'auto_explain.log_parameter_max_length=0',
    '-c',
    'auto_explain.sample_rate=0.1',
    '-c',
    `log_min_duration_statement=${slowMs}`,
  ];
}
