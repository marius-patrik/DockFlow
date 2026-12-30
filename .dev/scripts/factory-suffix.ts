/**
 * Per-domain factories for DB integration suites (database.md §20,
 * PLAN row 15): every builder mints process-unique natural keys, so
 * suites sharing one database never collide on shared mutable
 * fixtures; `withRollback` gives transaction-rollback isolation for
 * checks that must leave no rows behind. Scratch-database isolation
 * (schema-per-worker) is db-migration-replay-smoke.ts.
 */
let counter = 0;

export function factorySuffix(domain: string): string {
  counter += 1;
  return `${domain}-${process.pid}-${Date.now().toString(36)}-${counter}`;
}
