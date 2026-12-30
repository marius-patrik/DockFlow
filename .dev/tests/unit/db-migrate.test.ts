import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  migrationHash,
  migratorConnectionString,
  parseMigrationJournal,
  planMigrations,
  resolveMigrationsDir,
  splitMigrationStatements,
} from '../../../packages/server/src/db/migrate';

const journal = JSON.stringify({
  version: '7',
  dialect: 'postgresql',
  entries: [
    { idx: 1, version: '7', when: 200, tag: '0001_second', breakpoints: true },
    { idx: 0, version: '7', when: 100, tag: '0000_first', breakpoints: true },
  ],
});

describe('packaged migrator planning', () => {
  test('journal parses into idx order', () => {
    expect(parseMigrationJournal(journal)).toEqual([
      { idx: 0, when: 100, tag: '0000_first' },
      { idx: 1, when: 200, tag: '0001_second' },
    ]);
  });

  test('malformed journals throw naming the defect', () => {
    expect(() => parseMigrationJournal('{"entries":[]}')).toThrow('non-empty array');
    expect(() => parseMigrationJournal('{"entries":[{"idx":0,"when":1,"tag":"nope"}]}')).toThrow(
      'malformed',
    );
    expect(() =>
      parseMigrationJournal('{"entries":[{"idx":2,"when":1,"tag":"0002_gap"}]}'),
    ).toThrow('breaks the 0..n sequence');
  });

  test('pending selection is by recorded hash, in journal order', () => {
    const entries = parseMigrationJournal(journal);
    const sql = new Map([
      ['0000_first', 'create table a (id int);'],
      ['0001_second', 'create table b (id int);'],
    ]);
    const applied = new Set([migrationHash('create table a (id int);')]);
    expect(planMigrations(entries, sql, applied).map((m) => m.tag)).toEqual(['0001_second']);
    expect(planMigrations(entries, sql, new Set()).map((m) => m.tag)).toEqual([
      '0000_first',
      '0001_second',
    ]);
  });

  test('a journal entry without its SQL file fails closed', () => {
    const entries = parseMigrationJournal(journal);
    expect(() => planMigrations(entries, new Map([['0000_first', 'x']]), new Set())).toThrow(
      'migration 0001_second: SQL file missing',
    );
  });

  test('hash matches the sha256 drizzle-kit records', () => {
    expect(migrationHash('select 1;')).toBe(createHash('sha256').update('select 1;').digest('hex'));
  });

  test('statements split on breakpoints, empties dropped', () => {
    expect(
      splitMigrationStatements('create table a (id int);--> statement-breakpoint\n\nselect 1;'),
    ).toEqual(['create table a (id int);', 'select 1;']);
  });

  test('connection string prefers the migration URL and pins the session', () => {
    const url = new URL(
      migratorConnectionString({
        MIGRATION_DATABASE_URL: 'postgres://migrator@db:5432/app',
        DATABASE_URL: 'postgres://app@db:5432/app',
      }),
    );
    expect(url.username).toBe('migrator');
    // Same session contract as the checkout migrator: lock_timeout
    // fails a queued ACCESS EXCLUSIVE fast, row_security=off makes
    // data migrations error instead of silently updating 0 rows.
    expect(url.searchParams.get('options')).toBe(
      '-c TimeZone=UTC -c application_name=dockflow-migrator ' +
        '-c search_path=app,auth,system,public,pg_temp -c lock_timeout=5000 -c row_security=off',
    );
    expect(() => migratorConnectionString({})).toThrow('set MIGRATION_DATABASE_URL');
  });

  test('migrations dir resolves beside the migrator and via --dir', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dockflow-migrate-'));
    mkdirSync(path.join(root, 'db', 'migrations', 'meta'), { recursive: true });
    writeFileSync(path.join(root, 'db', 'migrations', 'meta', '_journal.json'), journal);
    expect(resolveMigrationsDir([], root, path.join(root, 'elsewhere'))).toBe(
      path.join(root, 'db', 'migrations'),
    );
    expect(resolveMigrationsDir(['--dir', 'db/migrations'], root, root)).toBe(
      path.join(root, 'db', 'migrations'),
    );
    expect(() => resolveMigrationsDir(['--dir', 'nope'], root, root)).toThrow(
      'no migrations found',
    );
  });

  test('the checked-in journal and SQL plan cleanly as a complete set', () => {
    const dir = path.resolve(import.meta.dir, '../../../packages/server/src/db/migrations');
    const entries = parseMigrationJournal(
      readFileSync(path.join(dir, 'meta', '_journal.json'), 'utf8'),
    );
    const sql = new Map(
      entries.map((entry) => [entry.tag, readFileSync(path.join(dir, `${entry.tag}.sql`), 'utf8')]),
    );
    expect(planMigrations(entries, sql, new Set()).map((m) => m.tag)).toEqual(
      entries.map((entry) => entry.tag),
    );
  });
});
