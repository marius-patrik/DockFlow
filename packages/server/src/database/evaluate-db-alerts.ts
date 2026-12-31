/**
 * Alert thresholds over a DB observability snapshot (database.md
 * §21). Pure: the snapshot collector gathers facts, this decides
 * what is worth surfacing. Thresholds are operational defaults, not
 * budgets — they name a condition to look at, never a pass/fail
 * gate for the app.
 */
export interface DbAlertInput {
  connections: number;
  maxConnections: number;
  poolWaiting: number;
  longTransactions: number;
  lockWaits: number;
  outboxOldestPendingSeconds: number | null;
  outboxDeadLettered?: number;
  jobsOldestDueSeconds?: number | null;
  jobsDeadLettered?: number;
  deadTupleRatio: number;
  autovacuumLaggingTables?: number;
  cacheHitRatio: number;
  pgStatStatements: boolean;
  replicationLagSeconds?: number | null;
  walArchiveFailures?: number;
  walArchiveLastSuccessAgeSeconds?: number | null;
  walArchiveStaleAfterSeconds?: number;
  unusedIndexes?: number;
  bloatedIndexes?: number;
}

export function evaluateDbAlerts(input: DbAlertInput): string[] {
  const alerts: string[] = [];
  if (input.maxConnections > 0 && input.connections / input.maxConnections > 0.8) {
    alerts.push('connections above 80% of max_connections');
  }
  if (input.poolWaiting > 0) alerts.push('app pool has waiting acquirers');
  if (input.longTransactions > 0) alerts.push('transactions open longer than 60s');
  if (input.lockWaits > 0) alerts.push('sessions waiting on locks');
  if (input.outboxOldestPendingSeconds !== null && input.outboxOldestPendingSeconds > 300) {
    alerts.push('oldest undelivered outbox event older than 5m');
  }
  if ((input.outboxDeadLettered ?? 0) > 0) {
    alerts.push('outbox events dead-lettered (see outbox_events.last_error)');
  }
  if (
    input.jobsOldestDueSeconds !== null &&
    input.jobsOldestDueSeconds !== undefined &&
    input.jobsOldestDueSeconds > 300
  ) {
    alerts.push('oldest due job pending longer than 5m (no worker claiming its kind?)');
  }
  if ((input.jobsDeadLettered ?? 0) > 0) {
    alerts.push('jobs dead-lettered (see jobs.last_error)');
  }
  if (input.deadTupleRatio > 0.2) alerts.push('dead tuples above 20% of live tuples');
  if ((input.autovacuumLaggingTables ?? 0) > 0) {
    alerts.push('tables with dead tuples not autovacuumed in 24h');
  }
  if (input.cacheHitRatio > 0 && input.cacheHitRatio < 0.9) {
    alerts.push('buffer cache hit ratio below 90%');
  }
  if (
    input.replicationLagSeconds !== null &&
    input.replicationLagSeconds !== undefined &&
    input.replicationLagSeconds > 60
  ) {
    alerts.push('replication replay lag above 60s');
  }
  if ((input.walArchiveFailures ?? 0) > 0) {
    alerts.push('WAL archiving has recorded failures (pg_stat_archiver)');
  }
  if (
    input.walArchiveLastSuccessAgeSeconds !== null &&
    input.walArchiveLastSuccessAgeSeconds !== undefined &&
    input.walArchiveLastSuccessAgeSeconds > (input.walArchiveStaleAfterSeconds ?? 3600)
  ) {
    alerts.push(
      'WAL archiving last succeeded over an hour ago (archive_command may be failing silently)',
    );
  }
  if ((input.unusedIndexes ?? 0) > 20) {
    alerts.push('more than 20 indexes have never been scanned');
  }
  if ((input.bloatedIndexes ?? 0) > 0) {
    alerts.push('indexes estimated over 50% bloated (REINDEX CONCURRENTLY candidates)');
  }
  if (!input.pgStatStatements) {
    alerts.push('pg_stat_statements not enabled (shared_preload_libraries)');
  }
  return alerts;
}
