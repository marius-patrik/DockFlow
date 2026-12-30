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

export interface MigrationReplayDuplicate {
  /** e.g. `column workspaces.kind` */
  object: string;
  firstTag: string;
  duplicateTag: string;
}

const REPLAY_PATTERNS: readonly {
  kind: string;
  pattern: RegExp;
  key: (match: RegExpMatchArray) => string;
}[] = [
  {
    kind: 'table',
    pattern: /\bcreate table (?!if not exists)"?(\w+)"?/gi,
    key: (m) => `table ${m[1]!.toLowerCase()}`,
  },
  {
    kind: 'column',
    pattern: /\balter table "?(\w+)"? add column (?!if not exists)"?(\w+)"?/gi,
    key: (m) => `column ${m[1]!.toLowerCase()}.${m[2]!.toLowerCase()}`,
  },
  {
    kind: 'constraint',
    pattern: /\balter table "?(\w+)"? add constraint "?(\w+)"?/gi,
    key: (m) => `constraint ${m[1]!.toLowerCase()}.${m[2]!.toLowerCase()}`,
  },
  {
    kind: 'index',
    pattern: /\bcreate (?:unique )?index (?!if not exists)"?(\w+)"?/gi,
    key: (m) => `index ${m[1]!.toLowerCase()}`,
  },
];

/**
 * Replay-from-scratch duplicate scan (PLAN row 20): walk the chain in
 * journal order and flag any non-idempotent CREATE TABLE / ADD
 * COLUMN / ADD CONSTRAINT / CREATE INDEX whose object an earlier
 * migration already created — fresh Postgres errors on the second
 * statement, so the chain cannot provision a new database.
 * `IF NOT EXISTS` forms are idempotent and exempt; `DROP INDEX` /
 * `DROP TABLE` / `DROP CONSTRAINT` clear the object so
 * drop-and-recreate (0015, 0034) passes.
 * Inline columns/constraints inside CREATE TABLE are registered too.
 */
export function migrationReplayDuplicates(
  files: readonly { tag: string; sql: string }[],
): MigrationReplayDuplicate[] {
  const seen = new Map<string, string>();
  const duplicates: MigrationReplayDuplicate[] = [];
  const register = (object: string, tag: string) => {
    const firstTag = seen.get(object);
    if (firstTag !== undefined) duplicates.push({ object, firstTag, duplicateTag: tag });
    else seen.set(object, tag);
  };
  for (const { tag, sql } of files) {
    const events: { index: number; run: () => void }[] = [];
    for (const { pattern, key } of REPLAY_PATTERNS)
      for (const match of sql.matchAll(pattern))
        events.push({ index: match.index, run: () => register(key(match), tag) });
    for (const match of sql.matchAll(
      /\bcreate table (?:if not exists )?"(\w+)" \(([\s\S]*?)\n\);/gi,
    )) {
      const table = match[1]!.toLowerCase();
      for (const line of match[2]!.split('\n')) {
        const column = line.trim().match(/^"(\w+)"\s/);
        if (column)
          events.push({
            index: match.index,
            run: () => register(`column ${table}.${column[1]!.toLowerCase()}`, tag),
          });
        const constraint = line.match(/\bconstraint "(\w+)"/i);
        if (constraint)
          events.push({
            index: match.index,
            run: () => register(`constraint ${table}.${constraint[1]!.toLowerCase()}`, tag),
          });
      }
    }
    for (const match of sql.matchAll(/\bdrop index (?:if exists )?"?(\w+)"?/gi))
      events.push({
        index: match.index,
        run: () => seen.delete(`index ${match[1]!.toLowerCase()}`),
      });
    for (const match of sql.matchAll(
      /\balter table "?(\w+)"? drop constraint (?:if exists )?"?(\w+)"?/gi,
    ))
      events.push({
        index: match.index,
        run: () => seen.delete(`constraint ${match[1]!.toLowerCase()}.${match[2]!.toLowerCase()}`),
      });
    for (const match of sql.matchAll(/\bdrop table (?:if exists )?"?(\w+)"?/gi))
      events.push({
        index: match.index,
        run: () => {
          const table = match[1]!.toLowerCase();
          for (const object of [...seen.keys()])
            if (
              object === `table ${table}` ||
              object.startsWith(`column ${table}.`) ||
              object.startsWith(`constraint ${table}.`)
            )
              seen.delete(object);
        },
      });
    for (const event of events.sort((a, b) => a.index - b.index)) event.run();
  }
  return duplicates;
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
  const duplicates = migrationReplayDuplicates(
    files.map((file) => ({
      tag: file.replace(/\.sql$/, ''),
      sql: readFileSync(path.join(dir, file), 'utf8'),
    })),
  );
  for (const duplicate of duplicates) {
    failures += 1;
    console.error(
      `replay duplicate: ${duplicate.object} created in ${duplicate.firstTag}, ` +
        `re-created in ${duplicate.duplicateTag} — fresh replay would fail`,
    );
  }
  if (failures > 0) process.exit(1);
  console.log(
    `db-migration-safety: ${files.length} migrations reviewed, ` +
      `0 replay duplicates, gate green`,
  );
}
