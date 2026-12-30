import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  migrationHash,
  planMigrations,
  SUPERSEDED_MIGRATION_HASHES,
} from '../../../packages/server/src/db/migrate';
import { auditDbSources, LEGACY_NON_WORKSPACE_TABLES } from '../../scripts/db-audit';
import { migrationReplayDuplicates } from '../../scripts/migration-replay-duplicates';
import { planRecordApplied } from '../../scripts/plan-record-applied';

/**
 * PLAN rows 18 + 20 (issue #224): shard-readiness ratchet and
 * migration-chain replay from scratch.
 */
const root = path.join(import.meta.dir, '..', '..', '..');

describe('migration replay duplicates (row 20)', () => {
  test('checked-in chain has no replay duplicates', () => {
    const dir = path.join(root, 'packages/server/src/db/migrations');
    const files = readdirSync(dir)
      .filter((file) => file.endsWith('.sql'))
      .sort()
      .map((file) => ({
        tag: file.replace(/\.sql$/, ''),
        sql: readFileSync(path.join(dir, file), 'utf8'),
      }));
    expect(migrationReplayDuplicates(files)).toEqual([]);
  });

  test('duplicate add column/constraint/index/table are flagged with both tags', () => {
    const duplicates = migrationReplayDuplicates([
      {
        tag: '0000_first',
        sql: [
          'CREATE TABLE "workspaces" (\n\t"id" uuid,\n\t"kind" text\n);',
          'ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_kind" CHECK (true);',
          'CREATE INDEX "workspaces_kind_idx" ON "workspaces" ("kind");',
        ].join('\n'),
      },
      {
        tag: '0001_second',
        sql: [
          'ALTER TABLE "workspaces" ADD COLUMN "kind" text;',
          'ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_kind" CHECK (true);',
          'CREATE INDEX "workspaces_kind_idx" ON "workspaces" ("kind");',
          'CREATE TABLE "workspaces" ("id" uuid);',
        ].join('\n'),
      },
    ]);
    expect(duplicates.map((d) => d.object).sort()).toEqual([
      'column workspaces.kind',
      'constraint workspaces.workspaces_kind',
      'index workspaces_kind_idx',
      'table workspaces',
    ]);
    expect(duplicates.every((d) => d.firstTag === '0000_first')).toBe(true);
    expect(duplicates.every((d) => d.duplicateTag === '0001_second')).toBe(true);
  });

  test('IF NOT EXISTS and drop-and-recreate are not duplicates', () => {
    expect(
      migrationReplayDuplicates([
        {
          tag: '0000_first',
          sql: 'CREATE TABLE "t" ("id" uuid); CREATE INDEX "t_id_idx" ON "t" ("id"); ALTER TABLE "t" ADD CONSTRAINT "t_id_check" CHECK (true);',
        },
        {
          tag: '0001_second',
          sql: [
            'ALTER TABLE "t" ADD COLUMN IF NOT EXISTS "id" uuid;',
            'CREATE INDEX IF NOT EXISTS "t_id_idx" ON "t" ("id");',
            'DROP INDEX "t_id_idx";',
            'CREATE INDEX "t_id_idx" ON "t" ("id");',
            'ALTER TABLE "t" DROP CONSTRAINT IF EXISTS "t_id_check";',
            'ALTER TABLE "t" ADD CONSTRAINT "t_id_check" CHECK (true);',
          ].join('\n'),
        },
      ]),
    ).toEqual([]);
  });

  test('superseded 0016 hash counts as applied in both migrators', () => {
    const tag = '0016_workspace-backfill-doc-log';
    const oldHash = SUPERSEDED_MIGRATION_HASHES[tag]![0]!;
    expect(oldHash).toMatch(/^[0-9a-f]{64}$/);
    const entries = [{ idx: 0, when: 100, tag }];
    const sqlByTag = new Map([[tag, 'select 1;']]);
    // A database that recorded the pre-fix file never re-runs it.
    expect(planMigrations(entries, sqlByTag, new Set([oldHash]))).toEqual([]);
    expect(planMigrations(entries, sqlByTag, new Set()).map((m) => m.tag)).toEqual([tag]);
    expect(planMigrations(entries, sqlByTag, new Set([migrationHash('select 1;')]))).toEqual([]);
    const plan = planRecordApplied({
      entries,
      sqlByTag: { [tag]: 'select 1;' },
      throughTag: tag,
      existingHashes: [oldHash],
    });
    expect(plan.record).toEqual([]);
  });
});

describe('shard-readiness ratchet (row 18)', () => {
  const table = (name: string, columns: string) => ({
    file: 'schema.ts',
    src:
      `export const ${name} = pgTable('${name}', { id: uuidv7PrimaryKey(), ` +
      `userId: text('user_id').notNull(), ${columns} });`,
  });

  test('new table without workspace_id fails; legacy entry passes; stale fails', () => {
    const widgets = table('widgets', '');
    expect(auditDbSources([widgets], [], []).errors.join('\n')).toContain(
      'widgets: no workspace_id',
    );
    expect(auditDbSources([widgets], [], ['widgets']).errors).toEqual([]);
    expect(auditDbSources([widgets], [], ['gadgets']).errors.join('\n')).toContain(
      'gadgets: stale LEGACY_NON_WORKSPACE_TABLES',
    );
    const scoped = {
      file: 'schema.ts',
      src:
        `export const widgets = pgTable('widgets', { id: uuidv7PrimaryKey(), ` +
        `workspaceId: workspaceIdColumn() }, ` +
        `(table) => [index('widgets_workspace_idx').on(table.workspaceId)]);`,
    };
    const result = auditDbSources([scoped], [], []);
    expect(result.errors).toEqual([]);
    expect(result.workspaceScopedCount).toBe(1);
  });

  test('real schema: 54 workspace-scoped, 21 legacy, zero errors', () => {
    expect(LEGACY_NON_WORKSPACE_TABLES.length).toBe(21);
    expect(new Set(LEGACY_NON_WORKSPACE_TABLES).size).toBe(21);
    const dir = path.join(root, 'packages/server/src/db');
    const sources = [
      ...readdirSync(dir)
        .filter((f) => f === 'schema.ts' || f.endsWith('-schema.ts'))
        .map((file) => ({ file, src: readFileSync(path.join(dir, file), 'utf8') })),
      ...readdirSync(path.join(dir, 'tables'))
        .filter((f) => f.endsWith('.ts'))
        .map((file) => ({
          file: `tables/${file}`,
          src: readFileSync(path.join(dir, 'tables', file), 'utf8'),
        })),
    ];
    const result = auditDbSources(sources);
    expect(result.errors).toEqual([]);
    expect(result.workspaceScopedCount).toBe(54);
  });
});
