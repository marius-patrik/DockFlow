import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { auditEvents, outboxEvents } from '../../../packages/client/src/db/audit-schema';
import { fileVersions } from '../../../packages/client/src/db/blob-schema';
import { docUpdates } from '../../../packages/client/src/db/doc-log-schema';
import { appRouter } from '../../../packages/server/src/trpc';
import { selectPrunableVersions } from '../../../packages/server/src/version-history/select-prunable-versions';
import { versionHistoryProcedures } from '../../../packages/server/src/version-history/version-history-procedures';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * database.md §6/§10/§22 tranche: named file versions + BRIN indexes
 * (migration 0048), explicit prune policy, temporal/history decision
 * recorded per domain, version-history API surface.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');
const migration = read('packages/server/src/db/migrations/0048_file-version-names-brin.sql');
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

describe('migration 0048 (§6 BRIN + §10 named file versions)', () => {
  test('file_versions carries a nullable name column', () => {
    expect(getTableColumns(fileVersions).name.notNull).toBe(false);
    const statements = migration
      .split('--> statement-breakpoint')
      .map((statement) =>
        statement
          .split('\n')
          .filter((line) => !line.trim().startsWith('--'))
          .join('\n')
          .trim()
          .replace(/;$/, ''),
      )
      .filter((statement) => statement.length > 0);
    expect(statements).toEqual([
      'ALTER TABLE "file_versions" ADD COLUMN "name" text',
      'ALTER TABLE "file_versions" ADD CONSTRAINT "file_versions_name_nonempty" CHECK ("file_versions"."name" is null or length(btrim("file_versions"."name")) > 0) NOT VALID',
      'ALTER TABLE "file_versions" VALIDATE CONSTRAINT "file_versions_name_nonempty"',
      'CREATE INDEX "audit_events_created_brin_idx" ON "audit_events" USING brin ("created_at")',
      'CREATE INDEX "outbox_events_created_brin_idx" ON "outbox_events" USING brin ("created_at")',
      'CREATE INDEX "doc_updates_created_brin_idx" ON "doc_updates" USING brin ("created_at")',
    ]);
  });
  test('BRIN indexes land on the append-only time axes in schema', () => {
    const indexNames = (table: never) =>
      getTableConfig(table).indexes.map((index) => index.config.name);
    expect(indexNames(auditEvents as never)).toContain('audit_events_created_brin_idx');
    expect(indexNames(outboxEvents as never)).toContain('outbox_events_created_brin_idx');
    expect(indexNames(docUpdates as never)).toContain('doc_updates_created_brin_idx');
  });
});

describe('version-history API + temporal decision (§10)', () => {
  test('router exposes list/restore/prune and is mounted', () => {
    expect(Object.keys(versionHistoryProcedures._def.record)).toEqual(['list', 'restore', 'prune']);
    expect(Object.keys(appRouter._def.record)).toContain('versionHistory');
  });
  test('restore is a new named version for doc and file', () => {
    for (const file of [
      'packages/server/src/version-history/restore-doc-version.ts',
      'packages/server/src/version-history/restore-file-version.ts',
    ]) {
      expect(tsStructure(read(file)).templates).toContain('Restored v${}');
    }
  });
  test('temporal decision box is checked with the per-domain record', () => {
    const line = databaseMd
      .split('\n')
      .find((candidate) => candidate.startsWith('- [x] Temporal/history decision per domain'));
    expect(line).toBeDefined();
    expect(line?.includes('no native system-versioned tables')).toBe(true);
  });
});
