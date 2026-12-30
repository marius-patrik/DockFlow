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

import { analyzeMigrationSql } from './analyze-migration-sql';
import { migrationGateFailures } from './migration-gate-failures';
import { migrationReplayDuplicates } from './migration-replay-duplicates';

export interface MigrationFinding {
  kind:
    | 'drop-table'
    | 'drop-column'
    | 'rename'
    | 'add-column-not-null-no-default'
    | 'set-not-null'
    | 'alter-column-type'
    | 'create-index-nonconcurrent'
    | 'rename-suspect'
    | 'data-insert';
  /** contract = breaks the previous app version; review = lock risk. */
  severity: 'contract' | 'review';
  statement: string;
}

export interface MigrationReplayDuplicate {
  /** e.g. `column workspaces.kind` */
  object: string;
  firstTag: string;
  duplicateTag: string;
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
    const blocking = migrationGateFailures(sql, idx);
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
