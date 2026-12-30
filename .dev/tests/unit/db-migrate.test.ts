import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  applyMigration,
  assertMigratorRole,
  migrationExecutionMode,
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

describe('non-transactional concurrent-index migrations (§5)', () => {
  const concurrent = {
    idx: 54,
    when: 5400,
    tag: '0054_example',
    hash: 'h54',
    sql:
      '-- dockflow:non-transactional\n' +
      'CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "nodes_workspace_id_id_idx" ' +
      'ON "nodes" USING btree ("workspace_id","id");',
  };

  test('mode is declared by the first line only', () => {
    expect(migrationExecutionMode(concurrent.sql)).toBe('non-transactional');
    expect(migrationExecutionMode('select 1;\n-- dockflow:non-transactional')).toBe(
      'transactional',
    );
  });

  test('concurrent index runs outside a transaction, journal row last', async () => {
    const calls: string[] = [];
    await applyMigration(
      {
        query: async (text: string) => {
          calls.push(text);
          return { rows: [] };
        },
      },
      concurrent,
    );
    expect(calls.some((call) => call === 'begin')).toBe(false);
    expect(calls[0]).toContain('CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS');
    expect(calls.at(-1)).toContain('insert into drizzle.__drizzle_migrations');
  });

  test('transactional migrations still wrap DDL + journal in one transaction', async () => {
    const calls: string[] = [];
    await applyMigration(
      {
        query: async (text: string) => {
          calls.push(text);
          return { rows: [] };
        },
      },
      { idx: 0, when: 1, tag: '0000_x', hash: 'h', sql: 'create table a (id int);' },
    );
    expect(calls).toEqual([
      'begin',
      'create table a (id int);',
      'insert into drizzle.__drizzle_migrations (hash, created_at) values ($1, $2)',
      'commit',
    ]);
  });

  test('non-index DDL under the marker and CONCURRENTLY without it refuse', async () => {
    const client = { query: async () => ({ rows: [] }) };
    await expect(
      applyMigration(client, {
        ...concurrent,
        sql: '-- dockflow:non-transactional\ncreate table a (id int);',
      }),
    ).rejects.toThrow('may only contain');
    await expect(
      applyMigration(client, {
        ...concurrent,
        sql: 'CREATE INDEX CONCURRENTLY IF NOT EXISTS "i" ON "t" ("c");',
      }),
    ).rejects.toThrow('cannot run in a transaction');
    // Non-idempotent concurrent DDL would not converge on re-run.
    await expect(
      applyMigration(client, {
        ...concurrent,
        sql: '-- dockflow:non-transactional\nCREATE INDEX CONCURRENTLY "i" ON "t" ("c");',
      }),
    ).rejects.toThrow('may only contain');
  });
});

describe('migrator/app role separation guard (§5)', () => {
  const roleClient = (row: Record<string, unknown>) => ({
    query: async () => ({ rows: [row] }),
  });

  test('enforce refuses the app role and a non-BYPASSRLS migrator', async () => {
    await expect(
      assertMigratorRole(
        roleClient({ name: 'dockflow_app', rolsuper: false, rolbypassrls: false }),
        {
          DATABASE_RLS_ENFORCEMENT: 'enforce',
        },
      ),
    ).rejects.toThrow('must not run as the app role');
    await expect(
      assertMigratorRole(
        roleClient({ name: 'dockflow_migrator', rolsuper: false, rolbypassrls: false }),
        { DATABASE_RLS_ENFORCEMENT: 'enforce' },
      ),
    ).rejects.toThrow('must be BYPASSRLS');
  });

  test('enforce accepts a BYPASSRLS migrator; warn keeps single-role working', async () => {
    await assertMigratorRole(
      roleClient({ name: 'dockflow_migrator', rolsuper: false, rolbypassrls: true }),
      { DATABASE_RLS_ENFORCEMENT: 'enforce' },
    );
    await assertMigratorRole(roleClient({ name: 'dockflow', rolsuper: true, rolbypassrls: true }), {
      DATABASE_RLS_ENFORCEMENT: 'warn',
    });
    await expect(
      assertMigratorRole(roleClient({ name: 'x' }), { DATABASE_RLS_ENFORCEMENT: 'maybe' }),
    ).rejects.toThrow('warn|enforce|off');
  });
});
