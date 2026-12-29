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
  deadTupleRatio: number;
  cacheHitRatio: number;
  pgStatStatements: boolean;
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
  if (input.deadTupleRatio > 0.2) alerts.push('dead tuples above 20% of live tuples');
  if (input.cacheHitRatio > 0 && input.cacheHitRatio < 0.9) {
    alerts.push('buffer cache hit ratio below 90%');
  }
  if (!input.pgStatStatements) {
    alerts.push('pg_stat_statements not enabled (shared_preload_libraries)');
  }
  return alerts;
}
