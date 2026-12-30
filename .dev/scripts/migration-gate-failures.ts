import { analyzeMigrationSql } from './analyze-migration-sql';
import type { MigrationFinding } from './db-migration-safety';
import { hasContractMarker } from './has-contract-marker';
import { hasDataMigrationMarker } from './has-data-migration-marker';

/**
 * Gate for one migration: contract findings require the contract
 * marker; review findings are reported, not blocking. From
 * migration 0036 on, INSERTs additionally require the
 * `-- data-migration:` marker (seed/reference data stays in seed
 * scripts, database.md §5; earlier migrations predate the rule and
 * are already applied everywhere). Returns the blocking findings
 * (empty = pass).
 */
export function migrationGateFailures(sql: string, fileIdx?: number): MigrationFinding[] {
  const findings = analyzeMigrationSql(sql);
  const blocking = hasContractMarker(sql)
    ? []
    : findings.filter((finding) => finding.severity === 'contract');
  if (fileIdx !== undefined && fileIdx >= 36 && !hasDataMigrationMarker(sql)) {
    blocking.push(...findings.filter((finding) => finding.kind === 'data-insert'));
  }
  return blocking;
}
