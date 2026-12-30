import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { evaluateDbAlerts } from './evaluate-db-alerts';

/**
 * DB observability snapshot (database.md §21): connections vs max,
 * pool waiters, long transactions, lock waits, dead-tuple ratio,
 * buffer cache hit ratio, outbox oldest-pending age, replication
 * lag, WAL archive failures, unused-index count and bytes, database
 * size, workspace count and per-workspace storage, and
 * `pg_stat_statements` presence with
 * the top statements by total
 * exec time when the extension is enabled. Query text from
 * pg_stat_statements is normalized by Postgres (literals replaced),
 * so no secrets/PII ride along. The query function is injected so
 * the mapping is unit-testable without a live database.
 */
export type ObservabilityQuery = (
  text: string,
) => Promise<{ rows: Array<Record<string, unknown>> }>;

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function collectDbObservability(input: {
  query: ObservabilityQuery;
  pool: { total: number; idle: number; waiting: number };
}) {
  const activity = await input.query(
    `select count(*) as connections,
            current_setting('max_connections')::int as max_connections,
            count(*) filter (where xact_start is not null
              and now() - xact_start > interval '60 seconds') as long_transactions,
            count(*) filter (where wait_event_type = 'Lock') as lock_waits
       from pg_stat_activity where datname = current_database()`,
  );
  const tuples = await input.query(
    `select coalesce(sum(n_live_tup), 0) as live, coalesce(sum(n_dead_tup), 0) as dead
       from pg_stat_user_tables`,
  );
  const cache = await input.query(
    `select coalesce(sum(blks_hit), 0) as hit, coalesce(sum(blks_read), 0) as read
       from pg_stat_database where datname = current_database()`,
  );
  const outbox = await input
    .query(
      `select extract(epoch from now() - min(created_at)
                filter (where status in ('pending', 'claimed'))) as oldest_seconds,
            count(*) filter (where status in ('pending', 'claimed')) as pending,
            count(*) filter (where status = 'claimed') as claimed,
            count(*) filter (where status = 'dead_letter') as dead_lettered
       from outbox_events`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return { rows: [{ oldest_seconds: null, pending: 0, claimed: 0, dead_lettered: 0 }] };
    });
  const replication = await input
    .query(
      `select extract(epoch from max(replay_lag)) as lag_seconds
         from pg_stat_replication`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return null;
    });
  const archiver = await input
    .query(
      `select failed_count,
              extract(epoch from now() - last_failed_time) as last_failure_age_seconds
         from pg_stat_archiver`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return null;
    });
  const indexes = await input
    .query(
      `select count(*) filter (where idx_scan = 0) as unused,
              coalesce(sum(pg_relation_size(indexrelid)), 0) as index_bytes
         from pg_stat_user_indexes`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return null;
    });
  const storage = await input
    .query(
      `select pg_database_size(current_database()) as database_bytes,
              (select count(*) from workspaces) as workspace_count`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return null;
    });
  const workspaceStorage = await input
    .query(
      `select w.id as workspace_id, w.kind, w.storage_bytes,
              sum(w.storage_bytes) over () as total_bytes,
              (select count(*) from file_versions fv where fv.workspace_id = w.id)
              + (select count(*) from doc_versions dv where dv.workspace_id = w.id)
                as versions
         from workspaces w where w.deleted_at is null
        order by w.storage_bytes desc limit 10`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return null;
    });
  const statements = await input
    .query(
      `select query, calls, total_exec_time
         from pg_stat_statements order by total_exec_time desc limit 10`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return null;
    });

  const a = activity.rows[0] ?? {};
  const live = num(tuples.rows[0]?.live);
  const dead = num(tuples.rows[0]?.dead);
  const hit = num(cache.rows[0]?.hit);
  const read = num(cache.rows[0]?.read);
  const oldest = outbox.rows[0]?.oldest_seconds;
  const snapshot = {
    connections: num(a.connections),
    maxConnections: num(a.max_connections),
    pool: input.pool,
    longTransactions: num(a.long_transactions),
    lockWaits: num(a.lock_waits),
    deadTupleRatio: live + dead === 0 ? 0 : dead / (live + dead),
    cacheHitRatio: hit + read === 0 ? 0 : hit / (hit + read),
    outboxPending: num(outbox.rows[0]?.pending),
    outboxClaimed: num(outbox.rows[0]?.claimed),
    outboxDeadLettered: num(outbox.rows[0]?.dead_lettered),
    outboxOldestPendingSeconds: oldest === null || oldest === undefined ? null : num(oldest),
    replicationLagSeconds:
      replication?.rows[0]?.lag_seconds === null || replication?.rows[0]?.lag_seconds === undefined
        ? null
        : num(replication.rows[0].lag_seconds),
    walArchiveFailures: num(archiver?.rows[0]?.failed_count),
    walArchiveLastFailureAgeSeconds:
      archiver?.rows[0]?.last_failure_age_seconds === null ||
      archiver?.rows[0]?.last_failure_age_seconds === undefined
        ? null
        : num(archiver.rows[0].last_failure_age_seconds),
    unusedIndexes: num(indexes?.rows[0]?.unused),
    indexBytes: num(indexes?.rows[0]?.index_bytes),
    databaseBytes: num(storage?.rows[0]?.database_bytes),
    workspaceCount: num(storage?.rows[0]?.workspace_count),
    // Per-workspace storage growth (§21): logical bytes counter
    // (reconciled by the backfill, incremented by version writers),
    // largest workspaces first with their version-row count.
    workspaceStorageBytes: num(workspaceStorage?.rows[0]?.total_bytes),
    workspaceStorage: (workspaceStorage?.rows ?? []).map((row) => ({
      workspaceId: String(row.workspace_id ?? ''),
      kind: String(row.kind ?? ''),
      storageBytes: num(row.storage_bytes),
      versions: num(row.versions),
    })),
    pgStatStatements: statements !== null,
    topStatements: (statements?.rows ?? []).map((row) => ({
      query: String(row.query ?? ''),
      calls: num(row.calls),
      totalExecTimeMs: num(row.total_exec_time),
    })),
  };
  return {
    ...snapshot,
    alerts: evaluateDbAlerts({
      connections: snapshot.connections,
      maxConnections: snapshot.maxConnections,
      poolWaiting: snapshot.pool.waiting,
      longTransactions: snapshot.longTransactions,
      lockWaits: snapshot.lockWaits,
      outboxOldestPendingSeconds: snapshot.outboxOldestPendingSeconds,
      outboxDeadLettered: snapshot.outboxDeadLettered,
      deadTupleRatio: snapshot.deadTupleRatio,
      cacheHitRatio: snapshot.cacheHitRatio,
      pgStatStatements: snapshot.pgStatStatements,
      replicationLagSeconds: snapshot.replicationLagSeconds,
      walArchiveFailures: snapshot.walArchiveFailures,
      unusedIndexes: snapshot.unusedIndexes,
    }),
  };
}
