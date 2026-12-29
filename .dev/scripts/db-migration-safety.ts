/**
 * Expand–contract review for checked-in migrations (issue #337,
 * database-contracts §7). Production schema changes are generated,
 * reviewed SQL: the expand step is additive and backward-compatible
 * with the previous app version; anything that removes or tightens
 * the old shape is a contract step and must say so in the migration
 * itself (`-- contract: <why no running version reads the old shape>`)
 * so the reviewer sees the justification in the diff, not in chat.
 *
 * This analyzer is the mechanical half: it classifies statements so a
 * contract-phase hazard cannot slip into an expand migration
 * unlabelled. Judgement (is the contract actually safe yet?) stays
 * with the reviewer reading the marker.
 */

export interface MigrationFinding {
  kind:
    | 'drop-table'
    | 'drop-column'
    | 'rename'
    | 'add-column-not-null-no-default'
    | 'set-not-null'
    | 'alter-column-type'
    | 'create-index-nonconcurrent';
  /** contract = breaks the previous app version; review = lock risk. */
  severity: 'contract' | 'review';
  statement: string;
}

const CONTRACT_MARKER = /^\s*--\s*contract:/im;

/** True when the migration carries its contract justification. */
export function hasContractMarker(sql: string): boolean {
  return CONTRACT_MARKER.test(sql);
}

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

/**
 * Gate for one migration: contract findings require the contract
 * marker; review findings are reported, not blocking. Returns the
 * blocking findings (empty = pass).
 */
export function migrationGateFailures(sql: string): MigrationFinding[] {
  const contract = analyzeMigrationSql(sql).filter((finding) => finding.severity === 'contract');
  return hasContractMarker(sql) ? [] : contract;
}

if (import.meta.main) {
  const { readdirSync, readFileSync } = await import('node:fs');
  const path = await import('node:path');
  const dir = path.join(import.meta.dir, '..', '..', 'packages/server/src/db/migrations');
  const files = readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .sort();
  let failures = 0;
  for (const file of files) {
    const sql = readFileSync(path.join(dir, file), 'utf8');
    // Migrations through 0013 predate the gate (baseline era, already
    // applied everywhere); from 0014 on, contract hazards must carry
    // their marker in the file and findings are printed for review.
    const idx = Number.parseInt(file.slice(0, 4), 10);
    if (idx >= 14) {
      for (const finding of analyzeMigrationSql(sql)) {
        console.log(`${file}: ${finding.severity} ${finding.kind} — ${finding.statement}`);
      }
    }
    const blocking = migrationGateFailures(sql);
    if (idx >= 14 && blocking.length > 0) {
      failures += blocking.length;
      console.error(
        `${file}: ${blocking.length} contract finding(s) without a '-- contract:' marker`,
      );
    }
  }
  if (failures > 0) process.exit(1);
  console.log(`db-migration-safety: ${files.length} migrations reviewed, gate green`);
}
