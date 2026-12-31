import { analyzeMigrationSql } from './analyze-migration-sql';
import type { MigrationFinding } from './db-migration-safety';
import { hasContractMarker } from './has-contract-marker';
import { hasDataMigrationMarker } from './has-data-migration-marker';

/**
 * Gate for one migration: contract findings require the contract
 * marker; seed INSERTs in migrations from 0036 require the
 * data-migration marker (database.md §5 — reference data lives in
 * seed scripts, backfills declare themselves); other review
 * findings are reported, not blocking. Returns the blocking
 * findings (empty = pass).
 */
export function migrationGateFailures(sql: string, idx?: number): MigrationFinding[] {
  const findings = analyzeMigrationSql(sql);
  const contract = findings.filter((finding) => finding.severity === 'contract');
  const blocking = hasContractMarker(sql) ? [] : contract;
  if (idx !== undefined && idx >= 36 && !hasDataMigrationMarker(sql)) {
    blocking.push(...findings.filter((finding) => finding.kind === 'data-insert'));
  }
  return blocking;
}
