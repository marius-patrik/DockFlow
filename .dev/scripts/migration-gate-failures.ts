import { analyzeMigrationSql } from './analyze-migration-sql';
import type { MigrationFinding } from './db-migration-safety';
import { hasContractMarker } from './has-contract-marker';

/**
 * Gate for one migration: contract findings require the contract
 * marker; review findings are reported, not blocking. Returns the
 * blocking findings (empty = pass).
 */
export function migrationGateFailures(sql: string): MigrationFinding[] {
  const contract = analyzeMigrationSql(sql).filter((finding) => finding.severity === 'contract');
  return hasContractMarker(sql) ? [] : contract;
}
