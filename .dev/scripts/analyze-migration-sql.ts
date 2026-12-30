import type { MigrationFinding } from './db-migration-safety';

function statements(sql: string): string[] {
  return sql
    .split(/--> statement-breakpoint|;/)
    .map((statement) =>
      statement
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim(),
    )
    .filter((statement) => statement.length > 0);
}

/** Classify every statement of one migration file. */
export function analyzeMigrationSql(sql: string): MigrationFinding[] {
  const findings: MigrationFinding[] = [];
  for (const statement of statements(sql)) {
    const normalized = statement.replace(/\s+/g, ' ');
    const push = (kind: MigrationFinding['kind'], severity: MigrationFinding['severity']) =>
      findings.push({ kind, severity, statement: normalized.slice(0, 160) });
    if (/^drop table\b/i.test(normalized)) push('drop-table', 'contract');
    if (/\bdrop column\b/i.test(normalized)) push('drop-column', 'contract');
    if (/\brename (to|column)\b/i.test(normalized)) push('rename', 'contract');
    if (
      /\badd column\b/i.test(normalized) &&
      /\bnot null\b/i.test(normalized) &&
      !/\bdefault\b/i.test(normalized)
    ) {
      push('add-column-not-null-no-default', 'contract');
    }
    if (/\balter column\b[^;]*\bset not null\b/i.test(normalized)) {
      push('set-not-null', 'contract');
    }
    if (/\balter column\b[^;]*\b(set data )?type\b/i.test(normalized)) {
      push('alter-column-type', 'contract');
    }
    if (/^create (unique )?index\b/i.test(normalized) && !/\bconcurrently\b/i.test(normalized)) {
      // Plain index builds hold a write lock for the build duration.
      // Drizzle's migrator runs in a transaction, so CONCURRENTLY needs
      // its own hand-written path; small/new tables are fine — the
      // finding makes the reviewer confirm which case this is.
      push('create-index-nonconcurrent', 'review');
    }
  }
  return findings;
}
