import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { fileVersions } from '../../../packages/client/src/db/blob-schema';
import { selectPrunableVersions } from '../../../packages/server/src/version-history/select-prunable-versions';

/**
 * database.md §6/§10/§22 tranche: named file versions + BRIN indexes
 * (migration 0045), explicit prune policy, temporal/history decision
 * recorded per domain, version-history API surface.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');
const migration = read('packages/server/src/db/migrations/0045_file-version-names-brin.sql');
const databaseMd = read('.agents/notes/requirements/database.md');

describe('prune policy (§10)', () => {
  const versions = [
    { versionNo: 1, name: null },
    { versionNo: 2, name: 'release' },
    { versionNo: 3, name: null },
    { versionNo: 4, name: null },
    { versionNo: 5, name: null },
  ];
  test('named and newest survive; unnamed beyond the window prune', () => {
    expect(selectPrunableVersions(versions, 2).sort()).toEqual([1, 3]);
    expect(selectPrunableVersions(versions, 0).sort()).toEqual([1, 3, 4]);
    expect(selectPrunableVersions(versions, 10)).toEqual([]);
  });
  test('newest overall survives even when unnamed and keep is zero', () => {
    expect(selectPrunableVersions([{ versionNo: 7, name: null }], 0)).toEqual([]);
  });
  test('junk keep count refuses', () => {
    expect(() => selectPrunableVersions(versions, -1)).toThrow();
    expect(() => selectPrunableVersions(versions, 1.5)).toThrow();
  });
});

describe('migration 0045 (§6 BRIN + §10 named file versions)', () => {
  test('file_versions carries a nullable name column', () => {
    expect(getTableColumns(fileVersions).name.notNull).toBe(false);
    expect(migration).toContain('ADD COLUMN "name" text');
    expect(migration).toContain('file_versions_name_nonempty');
  });
  test('BRIN indexes land on the append-only time axes in schema + migration', () => {
    for (const idx of [
      'audit_events_created_brin_idx',
      'outbox_events_created_brin_idx',
      'doc_updates_created_brin_idx',
    ]) {
      expect(migration).toContain(`CREATE INDEX "${idx}"`);
      expect(migration).toContain('USING brin ("created_at")');
    }
    expect(read('packages/client/src/db/audit-schema.ts')).toContain(
      "index('audit_events_created_brin_idx').using('brin', table.createdAt)",
    );
    expect(read('packages/client/src/db/doc-log-schema.ts')).toContain(
      "index('doc_updates_created_brin_idx').using('brin', table.createdAt)",
    );
  });
});

describe('version-history API + temporal decision (§10)', () => {
  test('router exposes list/restore/prune and is mounted', () => {
    const procedures = read('packages/server/src/version-history/version-history-procedures.ts');
    for (const name of ['list:', 'restore:', 'prune:']) expect(procedures).toContain(name);
    expect(read('packages/server/src/trpc.ts')).toContain(
      'versionHistory: versionHistoryProcedures',
    );
  });
  test('restore is a new named version for doc and file', () => {
    expect(read('packages/server/src/version-history/restore-doc-version.ts')).toContain(
      'Restored v',
    );
    expect(read('packages/server/src/version-history/restore-file-version.ts')).toContain(
      'Restored v',
    );
  });
  test('temporal decision box is checked with the per-domain record', () => {
    expect(databaseMd).toContain('- [x] Temporal/history decision per domain');
    expect(databaseMd).toContain('no native system-versioned tables');
  });
});
