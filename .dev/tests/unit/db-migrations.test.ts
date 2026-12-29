import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Row 121 / issue #337: production migrations. Every pgTable in
 * packages/client/src/db must be created by a checked-in migration in packages/server/src/db/migrations/, so a
 * schema change without `bun run db:generate` fails here instead of
 * silently relying on db:push in production.
 */
const root = path.join(import.meta.dir, '..', '..', '..');

function schemaTables(): string[] {
  const names = new Set<string>();
  const files = [
    ...readdirSync(path.join(root, 'packages/client/src/db'))
      .filter((f) => f.endsWith('schema.ts'))
      .map((f) => path.join(root, 'packages/client/src/db', f)),
    ...readdirSync(path.join(root, 'packages/client/src/db/tables'))
      .filter((f) => f.endsWith('.ts'))
      .map((f) => path.join(root, 'packages/client/src/db/tables', f)),
  ];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/pgTable\(\s*'([a-z0-9_]+)'/g)) names.add(m[1]!);
  }
  return [...names].sort();
}

function migrationSql(): string {
  return readdirSync(path.join(root, 'packages/server/src/db/migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => readFileSync(path.join(root, 'packages/server/src/db/migrations', f), 'utf8'))
    .join('\n');
}

describe('db migrations', () => {
  test('every schema table is created by a checked-in migration', () => {
    const sql = migrationSql();
    const missing = schemaTables().filter((t) => !sql.includes(`CREATE TABLE "${t}"`));
    expect(missing).toEqual([]);
  });

  test('journal entries match migration files', () => {
    const journal = JSON.parse(
      readFileSync(path.join(root, 'packages/server/src/db/migrations/meta/_journal.json'), 'utf8'),
    ) as { entries: { tag: string }[] };
    const files = readdirSync(path.join(root, 'packages/server/src/db/migrations'))
      .filter((f) => f.endsWith('.sql'))
      .map((f) => f.replace(/\.sql$/, ''))
      .sort();
    expect(journal.entries.map((e) => e.tag).sort()).toEqual(files);
  });
});
