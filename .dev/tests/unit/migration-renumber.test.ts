import { describe, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mergeRef } from '../../scripts/landing-merge';
import {
  isMigrationCollisionPath,
  MIGRATIONS_DIR,
  mergeFinalSnapshot,
  mergeMigrationJournal,
  planMigrationRenumber,
  rewriteTagReferences,
} from '../../scripts/migration-renumber';

describe('migration renumber planning', () => {
  test('incoming block shifts after dev last migration, order kept', () => {
    const plan = planMigrationRenumber(
      ['0030_a', '0031_b', '0032_db_export_schedules'],
      ['0033_tenant_rls_policies', '0032_workspace_id_not_null'],
    );
    expect(plan?.mapping).toEqual([
      {
        fromTag: '0032_workspace_id_not_null',
        toTag: '0033_workspace_id_not_null',
        fromIdx: 32,
        toIdx: 33,
      },
      {
        fromTag: '0033_tenant_rls_policies',
        toTag: '0034_tenant_rls_policies',
        fromIdx: 33,
        toIdx: 34,
      },
    ]);
  });

  test('aligned block needs no plan; exact tag and gaps hold for a human', () => {
    expect(planMigrationRenumber(['0032_a'], ['0033_b'])).toBeNull();
    expect(planMigrationRenumber(['0032_a'], ['0032_a'])).toBeNull();
    expect(planMigrationRenumber(['0032_a'], ['0032_b', '0034_c'])).toBeNull();
    expect(planMigrationRenumber([], ['0001_b'])).toBeNull();
  });

  test('collision paths are exactly journal and snapshots', () => {
    expect(isMigrationCollisionPath(`${MIGRATIONS_DIR}/meta/_journal.json`)).toBe(true);
    expect(isMigrationCollisionPath(`${MIGRATIONS_DIR}/meta/0032_snapshot.json`)).toBe(true);
    expect(isMigrationCollisionPath(`${MIGRATIONS_DIR}/0032_a.sql`)).toBe(false);
  });

  test('journal keeps dev entries and bumps renumbered when past dev', () => {
    const plan = planMigrationRenumber(['0002_ours'], ['0002_theirs'])!;
    const journal = (entries: object[]) => JSON.stringify({ version: '7', entries });
    const merged = mergeMigrationJournal(
      journal([{ idx: 2, version: '7', when: 5000, tag: '0002_ours', breakpoints: true }]),
      journal([{ idx: 2, version: '7', when: 3000, tag: '0002_theirs', breakpoints: true }]),
      plan,
    );
    expect(JSON.parse(merged!).entries).toEqual([
      { idx: 2, version: '7', when: 5000, tag: '0002_ours', breakpoints: true },
      { idx: 3, version: '7', when: 5001, tag: '0003_theirs', breakpoints: true },
    ]);
  });

  test('final snapshot merges both schemas; incompatible change holds', () => {
    const snap = (id: string, tables: object) =>
      JSON.stringify({ id, prevId: 'p', version: '7', tables });
    const merged = mergeFinalSnapshot(
      snap('base', { a: {} }),
      snap('ours', { a: {}, ours_table: {} }),
      snap('theirs', { a: {}, theirs_table: {} }),
      'ours',
    );
    const parsed = JSON.parse(merged!);
    expect(parsed.id).toBe('theirs');
    expect(parsed.prevId).toBe('ours');
    expect(Object.keys(parsed.tables).sort()).toEqual(['a', 'ours_table', 'theirs_table']);
    expect(
      mergeFinalSnapshot(
        JSON.stringify({ id: 'base', dialect: 'x' }),
        JSON.stringify({ id: 'ours', dialect: 'y' }),
        JSON.stringify({ id: 'theirs', dialect: 'z' }),
        'ours',
      ),
    ).toBeNull();
  });

  test('tag references rewrite exactly', () => {
    const plan = planMigrationRenumber(['0002_ours'], ['0002_theirs'])!;
    expect(rewriteTagReferences("expect(tag).toBe('0002_theirs')", plan)).toBe(
      "expect(tag).toBe('0003_theirs')",
    );
  });
});

describe('migration renumber at integrator merge', () => {
  // Spawns real git; generous timeout for loaded VMs (land-all pattern).
  test('colliding block lands renumbered with journal, snapshots, references', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-renumber-'));
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        cwd: dir,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Test',
          GIT_AUTHOR_EMAIL: 'test@localhost',
          GIT_COMMITTER_NAME: 'Test',
          GIT_COMMITTER_EMAIL: 'test@localhost',
        },
      });
    const write = (file: string, text: string) => {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      writeFileSync(path.join(dir, file), text);
    };
    const snapshot = (id: string, prevId: string, tables: string[]) =>
      `${JSON.stringify(
        {
          id,
          prevId,
          version: '7',
          dialect: 'postgresql',
          tables: Object.fromEntries(tables.map((t) => [t, {}])),
        },
        null,
        2,
      )}\n`;
    const journal = (entries: [number, number, string][]) =>
      `${JSON.stringify(
        {
          version: '7',
          dialect: 'postgresql',
          entries: entries.map(([idx, when, tag]) => ({
            idx,
            version: '7',
            when,
            tag,
            breakpoints: true,
          })),
        },
        null,
        2,
      )}\n`;
    try {
      git('init', '-q', '-b', 'dev');
      git('config', 'user.name', 'Test');
      git('config', 'user.email', 'test@localhost');
      write(`${MIGRATIONS_DIR}/0000_base.sql`, 'CREATE TABLE a (id int);\n');
      write(`${MIGRATIONS_DIR}/0001_next.sql`, 'CREATE TABLE b (id int);\n');
      write(`${MIGRATIONS_DIR}/meta/0000_snapshot.json`, snapshot('id0', '', ['a']));
      write(`${MIGRATIONS_DIR}/meta/0001_snapshot.json`, snapshot('id1', 'id0', ['a', 'b']));
      write(
        `${MIGRATIONS_DIR}/meta/_journal.json`,
        journal([
          [0, 1000, '0000_base'],
          [1, 2000, '0001_next'],
        ]),
      );
      git('add', '-A');
      git('commit', '-qm', 'base');
      git('checkout', '-qb', 'agent/slice');
      write(`${MIGRATIONS_DIR}/0002_theirs.sql`, 'CREATE TABLE theirs_table (id int);\n');
      write(`${MIGRATIONS_DIR}/0003_theirs2.sql`, 'CREATE TABLE theirs2 (id int);\n');
      write(
        `${MIGRATIONS_DIR}/meta/0002_snapshot.json`,
        snapshot('id-theirs', 'id1', ['a', 'b', 'theirs_table']),
      );
      write(
        `${MIGRATIONS_DIR}/meta/0003_snapshot.json`,
        snapshot('id-theirs2', 'id-theirs', ['a', 'b', 'theirs_table', 'theirs2']),
      );
      write(
        `${MIGRATIONS_DIR}/meta/_journal.json`,
        journal([
          [0, 1000, '0000_base'],
          [1, 2000, '0001_next'],
          [2, 3000, '0002_theirs'],
          [3, 3001, '0003_theirs2'],
        ]),
      );
      write('slice.test.ts', "expect(tag).toBe('0002_theirs');\n");
      git('add', '-A');
      git('commit', '-qm', 'slice migrations');
      git('checkout', '-q', 'dev');
      write(`${MIGRATIONS_DIR}/0002_ours.sql`, 'CREATE TABLE ours_table (id int);\n');
      write(
        `${MIGRATIONS_DIR}/meta/0002_snapshot.json`,
        snapshot('id-ours', 'id1', ['a', 'b', 'ours_table']),
      );
      write(
        `${MIGRATIONS_DIR}/meta/_journal.json`,
        journal([
          [0, 1000, '0000_base'],
          [1, 2000, '0001_next'],
          [2, 5000, '0002_ours'],
        ]),
      );
      git('add', '-A');
      git('commit', '-qm', 'dev migration');

      const outcome = await mergeRef(dir, 'agent/slice');
      expect(outcome.ok, JSON.stringify(outcome)).toBe(true);
      expect(git('status', '--porcelain')).toBe('');
      for (const file of ['0002_ours.sql', '0003_theirs.sql', '0004_theirs2.sql'])
        expect(existsSync(path.join(dir, MIGRATIONS_DIR, file))).toBe(true);
      expect(existsSync(path.join(dir, MIGRATIONS_DIR, '0002_theirs.sql'))).toBe(false);
      const entries = JSON.parse(
        readFileSync(path.join(dir, MIGRATIONS_DIR, 'meta/_journal.json'), 'utf8'),
      ).entries;
      expect(entries.map((e: { idx: number; tag: string }) => [e.idx, e.tag])).toEqual([
        [0, '0000_base'],
        [1, '0001_next'],
        [2, '0002_ours'],
        [3, '0003_theirs'],
        [4, '0004_theirs2'],
      ]);
      expect(entries.map((e: { when: number }) => e.when)).toEqual([1000, 2000, 5000, 5001, 5002]);
      const snap3 = JSON.parse(
        readFileSync(path.join(dir, MIGRATIONS_DIR, 'meta/0003_snapshot.json'), 'utf8'),
      );
      expect(snap3).toMatchObject({ id: 'id-theirs', prevId: 'id-ours' });
      const snap4 = JSON.parse(
        readFileSync(path.join(dir, MIGRATIONS_DIR, 'meta/0004_snapshot.json'), 'utf8'),
      );
      expect(snap4).toMatchObject({ id: 'id-theirs2', prevId: 'id-theirs' });
      expect(Object.keys(snap4.tables).sort()).toEqual([
        'a',
        'b',
        'ours_table',
        'theirs2',
        'theirs_table',
      ]);
      const snap2 = JSON.parse(
        readFileSync(path.join(dir, MIGRATIONS_DIR, 'meta/0002_snapshot.json'), 'utf8'),
      );
      expect(snap2.id).toBe('id-ours');
      // The renumber rewrites references to the moved tag in slice files.
      expect(readFileSync(path.join(dir, 'slice.test.ts'), 'utf8')).toBe(
        "expect(tag).toBe('0003_theirs');\n",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 180_000);
});
