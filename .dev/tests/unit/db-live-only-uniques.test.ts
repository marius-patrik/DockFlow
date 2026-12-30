import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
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
        // Composite parent keys ((workspace_id|node_id), id) are
        // identity too: a composite FK must resolve trashed parents,
        // so the key spans live and trashed rows by design (§19).
        const compositeParentKey =
          entry?.disposition === 'parent-scoped' && entry.columns.at(-1) === 'id';
        if (entry?.disposition === 'global-identity' || compositeParentKey) {
          expect(index.config.where, index.config.name).toBeUndefined();
        } else {
          expect(index.config.where, index.config.name).toBeDefined();
        }
      }
    }
    expect(checked.sort()).toEqual([
      'conversations.conversations_uuid_id_idx',
      'node_comments.node_comments_node_id_id_idx',
      'node_comments.node_comments_source_key_idx',
      'nodes.nodes_live_parent_lower_name_idx',
      'nodes.nodes_workspace_id_id_idx',
      'tags.tags_live_workspace_name_idx',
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

describe('ON CONFLICT predicates repeat partial-unique predicates (§11)', () => {
  // Every partial unique index in the schema, by table + column set.
  const partialUniques: Array<{ table: string; name: string; columns: string[] }> = [];
  // Drizzle export name -> { property: column name } for target refs.
  const exportColumns = new Map<string, Map<string, string>>();
  for (const [exportName, value] of Object.entries(schema)) {
    let config: ReturnType<typeof getTableConfig>;
    try {
      config = getTableConfig(value as never);
    } catch {
      continue;
    }
    const props = new Map<string, string>();
    for (const [prop, column] of Object.entries(value as Record<string, unknown>)) {
      const name = (column as { name?: unknown })?.name;
      if (typeof name === 'string') props.set(prop, name);
    }
    exportColumns.set(exportName, props);
    for (const index of config.indexes) {
      if (!index.config.unique || index.config.where === undefined) continue;
      partialUniques.push({
        table: getTableName(value as never),
        name: index.config.name ?? '',
        columns: index.config.columns
          .map((column) => (column as { name?: string }).name ?? '')
          .filter(Boolean)
          .sort(),
      });
    }
  }

  function serverSources(dir: string): Array<{ file: string; src: string }> {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return serverSources(full);
      return entry.name.endsWith('.ts') ? [{ file: full, src: readFileSync(full, 'utf8') }] : [];
    });
  }

  test('partial uniques are inventoried from the live schema', () => {
    expect(partialUniques.map((entry) => entry.name).sort()).toEqual([
      'chat_messages_sender_client_idx',
      'jobs_dedupe_active_idx',
      'music_stations_user_source_external_unique',
      'node_comments_source_key_idx',
      'node_shares_live_user_idx',
      'node_shares_live_workspace_idx',
      'nodes_live_parent_lower_name_idx',
      'plugin_scope_state_account_idx',
      'plugin_scope_state_install_idx',
      'tags_live_workspace_name_idx',
      'workspaces_owner_slug_idx',
      'workspaces_personal_owner_idx',
    ]);
  });

  test('drizzle onConflict targets on partial uniques carry targetWhere', () => {
    const violations: string[] = [];
    const root = join(import.meta.dir, '../../../packages/server/src');
    for (const { file, src } of serverSources(root)) {
      for (const match of src.matchAll(/\.onConflictDo(?:Update|Nothing)\(\{([\s\S]*?)\}\)/g)) {
        const body = match[1] ?? '';
        const target = body.match(/target:\s*(\[[^\]]*\]|\w+\.\w+)/)?.[1];
        if (!target) continue; // no target: any unique, predicate-free
        const refs = [...target.matchAll(/(\w+)\.(\w+)/g)];
        if (refs.length === 0) continue;
        const tableVar = refs[0]?.[1] ?? '';
        const props = exportColumns.get(tableVar);
        if (!props) continue;
        const columns = refs
          .map((ref) => props.get(ref[2] ?? '') ?? '')
          .filter(Boolean)
          .sort();
        const partial = partialUniques.find(
          (entry) =>
            entry.columns.join(',') === columns.join(',') &&
            // Same table: the export's table name must match.
            entry.table ===
              (() => {
                try {
                  return getTableName((schema as Record<string, unknown>)[tableVar] as never);
                } catch {
                  return '';
                }
              })(),
        );
        if (partial && !body.includes('targetWhere'))
          violations.push(
            `${file}: onConflict target ${target} hits partial unique ${partial.name} without targetWhere`,
          );
      }
    }
    expect(violations).toEqual([]);
  });

  test('raw ON CONFLICT with a column target repeats a predicate when partial', () => {
    const violations: string[] = [];
    const root = join(import.meta.dir, '../../../packages/server/src');
    for (const { file, src } of serverSources(root)) {
      for (const match of src.matchAll(
        /on conflict \(([a-z_, ]+)\)\s*([\s\S]{0,120}?)(?:do nothing|do update)/gi,
      )) {
        const columns = (match[1] ?? '')
          .split(',')
          .map((c) => c.trim())
          .sort();
        const between = (match[2] ?? '').trim().toLowerCase();
        const partial = partialUniques.find(
          (entry) => entry.columns.join(',') === columns.join(','),
        );
        if (partial && !between.startsWith('where'))
          violations.push(
            `${file}: raw on conflict (${columns}) hits partial unique ${partial.name} without predicate`,
          );
      }
    }
    expect(violations).toEqual([]);
  });
});
