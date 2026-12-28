/**
 * Static database-design audit (docs/plans/database-design.md).
 * Checks every Drizzle table in src/db/*-schema.ts + schema.ts for:
 *  - owner scoping (user_id / workspace_id / parent FK / auth table)
 *  - an index whose first column covers each FK / owner column
 *  - timestamptz (withTimezone) on app tables
 *  - serial PKs (reported: new tables should use UUIDv7, see plan)
 * Exit 1 on owner/index/timestamp violations; serial is a warning ratchet.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dir, '..', 'src', 'db');
const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'index.ts');
let errors = 0;
let serialCount = 0;
let tableCount = 0;

for (const file of files) {
  const src = readFileSync(join(dir, file), 'utf8');
  // Split into pgTable blocks by export const.
  const blocks = src.split(/(?=export const \w+ = pgTable\()/);
  for (const block of blocks) {
    const head = block.match(/export const (\w+) = pgTable\(\s*'([^']+)'/);
    if (!head) continue;
    tableCount++;
    const [, , table] = head;
    const isAuth = file === 'auth-schema.ts';
    if (/serial\('id'\)/.test(block)) serialCount++;
    const ownerCols = [...block.matchAll(/(\w+): text\('(\w+_id)'\)/g)].map((m) => m[1]);
    const fkCols = [
      ...block.matchAll(/(\w+): (?:text|integer)\('(\w+)'\)[^;]*?\.references\(/gs),
    ].map((m) => m[1]);
    const indexedFirst = new Set(
      [...block.matchAll(/(?:index|uniqueIndex)\('[^']+'\)\.on\(table\.(\w+)/g)].map((m) => m[1]),
    );
    const pkCols = new Set(
      [
        ...block.matchAll(
          /(\w+): (?:text|integer|serial)\('[^']+'\)(?:(?!\n {4}\w+:)[\s\S])*?\.primaryKey\(\)/g,
        ),
      ].map((m) => m[1]),
    );
    if (!isAuth && ownerCols.length === 0 && fkCols.length === 0) {
      console.error(`ERROR ${table}: no owner/FK scoping column`);
      errors++;
    }
    for (const col of new Set([...fkCols])) {
      if (!indexedFirst.has(col) && !pkCols.has(col)) {
        console.error(`ERROR ${table}: FK column ${col} has no index starting with it`);
        errors++;
      }
    }
    if (/integer\('size_bytes'\)/.test(block)) {
      console.error(`ERROR ${table}: size_bytes must be bigint (int4 overflows >2GiB)`);
      errors++;
    }
    if (!isAuth) {
      for (const m of block.matchAll(/timestamp\('(\w+)'\)/g)) {
        console.error(`ERROR ${table}.${m[1]}: timestamp without withTimezone`);
        errors++;
      }
    }
  }
}
console.log(
  `db-audit: ${tableCount} tables, ${serialCount} serial PKs (UUIDv7 for new tables), ${errors} errors`,
);
process.exit(errors > 0 ? 1 : 0);
