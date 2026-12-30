import type { MigrationReplayDuplicate } from './db-migration-safety';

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
 * drop-and-recreate (0015, 0036) passes.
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
