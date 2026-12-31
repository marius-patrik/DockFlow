import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { evaluateDbAlerts } from './evaluate-db-alerts';

/**
 * DB observability snapshot (database.md §21): connections vs max,
 * pool waiters, long transactions, lock waits, dead-tuple ratio
 * and autovacuum lag (tables carrying dead tuples whose last
 * autovacuum is older than a day, or never ran with 10k+ dead
 * tuples — a fresh install's migration churn stays quiet),
 * buffer cache hit ratio, outbox oldest-pending age, job queue
 * depth/age (pending/running/dead-lettered, oldest due pending),
 * replication
 * lag, WAL archive failures, unused-index count and bytes, estimated
 * index bloat (btree size vs the pages its tuples and average key
 * widths need at the default fillfactor — an estimate from catalog
 * statistics, not pgstattuple), database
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
  const autovacuum = await input
    .query(
      `select count(*) filter (
                where n_dead_tup > 0
                  and (now() - last_autovacuum > interval '24 hours'
                    or (last_autovacuum is null and n_dead_tup >= 10000))
              ) as lagging_tables,
              extract(epoch from now() - min(last_autovacuum)
                filter (where n_dead_tup > 0)) as oldest_seconds
         from pg_stat_user_tables`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return null;
    });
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
  const jobQueue = await input
    .query(
      `select extract(epoch from now() - min(run_at)
                filter (where status = 'pending' and run_at <= now())) as oldest_due_seconds,
            count(*) filter (where status = 'pending') as pending,
            count(*) filter (where status = 'running') as running,
            count(*) filter (where status = 'dead_letter') as dead_lettered
       from jobs`,
    )
    .catch((error: unknown) => {
      ignoreCaughtError(
        'collect db observability',
        error,
        'optional status query; the fallback reports unknown',
      );
      return { rows: [{ oldest_due_seconds: null, pending: 0, running: 0, dead_lettered: 0 }] };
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
      `select failed_count, archived_count,
              extract(epoch from now() - last_failed_time) as last_failure_age_seconds,
              extract(epoch from now() - last_archived_time) as last_success_age_seconds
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
  const bloat = await input
    .query(
      `with idx as (
         select i.oid, i.relname, i.reltuples,
                pg_relation_size(i.oid) as actual_bytes,
                coalesce((
                  select sum(coalesce(st.avg_width, 8))
                    from unnest(string_to_array(ix.indkey::text, ' ')::int[]) as k(attnum)
                    join pg_attribute a
                      on a.attrelid = t.oid and a.attnum = k.attnum
                    left join pg_stats st
                      on st.schemaname = n.nspname
                     and st.tablename = t.relname
                     and st.attname = a.attname
                ), 8) as key_width
           from pg_class i
           join pg_index ix on ix.indexrelid = i.oid
           join pg_class t on t.oid = ix.indrelid
           join pg_namespace n on n.oid = t.relnamespace
           join pg_am am on am.oid = i.relam and am.amname = 'btree'
          where n.nspname not in ('pg_catalog', 'information_schema')
            and i.reltuples > 0
       ), est as (
         select actual_bytes,
                greatest(actual_bytes - (
                  ceil(greatest(reltuples, 0) * (key_width + 16)
                       / (current_setting('block_size')::numeric * 0.9 - 24)) + 1
                ) * current_setting('block_size')::numeric, 0) as bloat_bytes
           from idx
       )
       select count(*) filter (
                where actual_bytes >= 1048576 and bloat_bytes > actual_bytes / 2
              ) as bloated,
              coalesce(sum(bloat_bytes) filter (
                where actual_bytes >= 1048576 and bloat_bytes > actual_bytes / 2
              ), 0) as bloat_bytes
         from est`,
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
    autovacuumLaggingTables: num(autovacuum?.rows[0]?.lagging_tables),
    autovacuumOldestSeconds:
      autovacuum?.rows[0]?.oldest_seconds === null ||
      autovacuum?.rows[0]?.oldest_seconds === undefined
        ? null
        : num(autovacuum.rows[0].oldest_seconds),
    cacheHitRatio: hit + read === 0 ? 0 : hit / (hit + read),
    outboxPending: num(outbox.rows[0]?.pending),
    outboxClaimed: num(outbox.rows[0]?.claimed),
    outboxDeadLettered: num(outbox.rows[0]?.dead_lettered),
    outboxOldestPendingSeconds: oldest === null || oldest === undefined ? null : num(oldest),
    jobsPending: num(jobQueue.rows[0]?.pending),
    jobsRunning: num(jobQueue.rows[0]?.running),
    jobsDeadLettered: num(jobQueue.rows[0]?.dead_lettered),
    jobsOldestDueSeconds:
      jobQueue.rows[0]?.oldest_due_seconds === null ||
      jobQueue.rows[0]?.oldest_due_seconds === undefined
        ? null
        : num(jobQueue.rows[0].oldest_due_seconds),
    replicationLagSeconds:
      replication?.rows[0]?.lag_seconds === null || replication?.rows[0]?.lag_seconds === undefined
        ? null
        : num(replication.rows[0].lag_seconds),
    walArchiveFailures: num(archiver?.rows[0]?.failed_count),
    walArchivedCount: num(archiver?.rows[0]?.archived_count),
    walArchiveLastSuccessAgeSeconds:
      archiver?.rows[0]?.last_success_age_seconds === null ||
      archiver?.rows[0]?.last_success_age_seconds === undefined
        ? null
        : num(archiver.rows[0].last_success_age_seconds),
    walArchiveLastFailureAgeSeconds:
      archiver?.rows[0]?.last_failure_age_seconds === null ||
      archiver?.rows[0]?.last_failure_age_seconds === undefined
        ? null
        : num(archiver.rows[0].last_failure_age_seconds),
    unusedIndexes: num(indexes?.rows[0]?.unused),
    indexBytes: num(indexes?.rows[0]?.index_bytes),
    indexBloatEstimated: bloat !== null,
    bloatedIndexes: num(bloat?.rows[0]?.bloated),
    indexBloatBytes: num(bloat?.rows[0]?.bloat_bytes),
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
      jobsOldestDueSeconds: snapshot.jobsOldestDueSeconds,
      jobsDeadLettered: snapshot.jobsDeadLettered,
      deadTupleRatio: snapshot.deadTupleRatio,
      autovacuumLaggingTables: snapshot.autovacuumLaggingTables,
      cacheHitRatio: snapshot.cacheHitRatio,
      pgStatStatements: snapshot.pgStatStatements,
      replicationLagSeconds: snapshot.replicationLagSeconds,
      walArchiveFailures: snapshot.walArchiveFailures,
      walArchiveLastSuccessAgeSeconds: snapshot.walArchiveLastSuccessAgeSeconds,
      unusedIndexes: snapshot.unusedIndexes,
      bloatedIndexes: snapshot.bloatedIndexes,
    }),
  };
}
