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
  const droppedColumns = new Map<string, string[]>();
  const addedColumns = new Map<string, string[]>();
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
    if (/^insert into\b/i.test(normalized)) push('data-insert', 'review');
    const drop = normalized.match(
      /^alter table (?:only )?"?([a-z0-9_]+)"? drop column (?:if exists )?"?([a-z0-9_]+)"?/i,
    );
    if (drop) {
      const table = (drop[1] as string).toLowerCase();
      droppedColumns.set(table, [...(droppedColumns.get(table) ?? []), drop[2] as string]);
    }
    const add = normalized.match(
      /^alter table (?:only )?"?([a-z0-9_]+)"? add column (?:if not exists )?"?([a-z0-9_]+)"?/i,
    );
    if (add) {
      const table = (add[1] as string).toLowerCase();
      addedColumns.set(table, [...(addedColumns.get(table) ?? []), add[2] as string]);
    }
  }
  // Rename safety (database.md §5): dropping a column and adding one
  // on the same table in a single migration is exactly what a
  // generator emits for a rename it failed to recognise — the old
  // column's data dies. A real rename is hand-written
  // (RENAME COLUMN, itself a contract finding); a deliberate
  // drop+add says so in the contract marker.
  for (const [table, dropped] of droppedColumns) {
    const added = addedColumns.get(table);
    if (!added) continue;
    findings.push({
      kind: 'rename-suspect',
      severity: 'contract',
      statement:
        `${table}: drops ${dropped.join(', ')} and adds ${added.join(', ')} ` +
        'in one migration — hand-write RENAME COLUMN if this is a rename',
    });
  }
  return findings;
}
