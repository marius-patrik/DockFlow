import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTableName } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../../../packages/server/src/db/schema';
import { UNIQUE_INVENTORY } from '../../../packages/server/src/db/tenant-uniques';

/**
 * database.md §11 live-only uniqueness: every unique index on a
 * soft-deleted table (deleted_at / trashed_at) is partial on live
 * rows, so trashing frees the value for reuse and restore-over-reuse
 * surfaces a unique violation. Global-identity uniques (uuid_id,
 * classified `global-identity` in the tenant-uniques inventory) stay
 * unique across trashed rows: identity is never freed for reuse.
 */
describe('live-only partial uniques (§11)', () => {
  test('workspace slug unique is partial on live rows', () => {
    const config = getTableConfig(schema.workspaces);
    const slug = config.indexes.find((index) => index.config.name === 'workspaces_owner_slug_idx');
    expect(slug?.config.unique).toBe(true);
    expect(slug?.config.where).toBeDefined();
    const entry = UNIQUE_INVENTORY.find(
      (candidate) => candidate.name === 'workspaces_owner_slug_idx',
    );
    expect(entry?.partialWhere).toBe('deleted_at is null');
  });

  test('every unique on a soft-deleted table is live-partial', () => {
    const checked: string[] = [];
    for (const value of Object.values(schema)) {
      let config: ReturnType<typeof getTableConfig>;
      try {
        config = getTableConfig(value as never);
      } catch {
        continue;
      }
      const columns = config.columns.map((column) => column.name);
      if (!columns.includes('deleted_at') && !columns.includes('trashed_at')) continue;
      for (const index of config.indexes.filter((candidate) => candidate.config.unique)) {
        checked.push(`${getTableName(value as never)}.${index.config.name}`);
        const entry = UNIQUE_INVENTORY.find((candidate) => candidate.name === index.config.name);
        if (entry?.disposition === 'global-identity') {
          expect(index.config.where, index.config.name).toBeUndefined();
        } else {
          expect(index.config.where, index.config.name).toBeDefined();
        }
      }
    }
    expect(checked.sort()).toEqual([
      'conversations.conversations_uuid_id_idx',
      'nodes.nodes_live_parent_lower_name_idx',
      'workspaces.workspaces_owner_slug_idx',
      'workspaces.workspaces_personal_owner_idx',
    ]);
  });

  test('migration recreates the slug index as live-partial', () => {
    const sql = readFileSync(
      join(
        import.meta.dir,
        '../../../packages/server/src/db/migrations/0044_workspace-slug-live-unique.sql',
      ),
      'utf8',
    );
    const statements = sql
      .replace(/^--.*$/gm, '')
      .replaceAll('--> statement-breakpoint', '')
      .split(';')
      .map((statement) => statement.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    expect(statements).toEqual([
      'DROP INDEX "workspaces_owner_slug_idx"',
      'CREATE UNIQUE INDEX "workspaces_owner_slug_idx" ON "workspaces" USING btree ("owner_id","slug") WHERE "workspaces"."deleted_at" is null',
    ]);
  });
});
