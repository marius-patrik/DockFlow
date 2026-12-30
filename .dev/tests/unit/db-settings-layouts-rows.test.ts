import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  DEFAULT_LAYOUT_NAME,
  layouts,
  nodeShares,
  shareLinks,
  userSettings,
  workspaceSettings,
} from '../../../packages/client/src/db/schema';
import {
  SETTINGS_LAYOUTS_TRANSFORM_SQL,
  WORKSPACE_SETTINGS_RLS_POLICIES,
  WORKSPACE_SETTINGS_RLS_SQL,
} from '../../../packages/server/src/db/settings-layouts-rows-sql';
import { assembleSettingsObject } from '../../../packages/server/src/settings-rows/assemble-settings-object';
import { diffSettingsObject } from '../../../packages/server/src/settings-rows/diff-settings-object';
import { SETTINGS_VERSION_KEY } from '../../../packages/server/src/settings-rows/settings-version-key';

/**
 * Settings/layouts named rows (database.md §1, PLAN rows 20+21,
 * migration 0068): per-key settings + workspace defaults, named
 * layouts, and the row-21 sharing tables verified already landed
 * (0052) with no duplicate in 0057. Live-Postgres proof (explode,
 * diff write, named-layout uniqueness, workspace RLS) is in
 * `.dev/scripts/db-wiring-smoke.ts`.
 */

const root = path.join(import.meta.dir, '..', '..', '..');
const migration = readFileSync(
  path.join(root, 'packages/server/src/db/migrations/0068_settings-layouts-named-rows.sql'),
  'utf8',
);

describe('settings/layouts schema shape (§1)', () => {
  test('user_settings is per-key rows keyed (user_id, key)', () => {
    const config = getTableConfig(userSettings);
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['user_id', 'key']);
    expect(config.columns.map((c) => c.name)).toEqual([
      'user_id',
      'key',
      'value',
      'schema_version',
      'version',
      'updated_at',
    ]);
    expect(config.checks.map((c) => c.name).sort()).toEqual([
      'user_settings_key_length',
      'user_settings_schema_version_positive',
      'user_settings_value_size_cap',
      'user_settings_version_positive',
    ]);
  });

  test('workspace_settings is per-key rows keyed (workspace_id, key)', () => {
    const config = getTableConfig(workspaceSettings);
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['workspace_id', 'key']);
    expect(config.foreignKeys).toHaveLength(2);
    expect(config.columns.find((c) => c.name === 'workspace_id')?.notNull).toBe(true);
  });

  test('layouts are named rows with surrogate id and per-account name unique', () => {
    const config = getTableConfig(layouts);
    expect(config.columns.map((c) => c.name)).toEqual([
      'id',
      'user_id',
      'workspace_id',
      'name',
      'state',
      'schema_version',
      'version',
      'created_at',
      'updated_at',
    ]);
    expect(config.columns.find((c) => c.name === 'id')?.primary).toBe(true);
    const uniques = config.indexes.filter((i) => i.config.unique);
    expect(uniques.map((i) => i.config.name)).toEqual(['layouts_user_name_lower_idx']);
    expect(DEFAULT_LAYOUT_NAME).toBe('Default');
  });

  test('row 21 sharing tables exist once and 0057 does not recreate them', () => {
    expect(getTableConfig(nodeShares).name).toBe('node_shares');
    expect(getTableConfig(shareLinks).name).toBe('share_links');
    expect(migration).not.toContain('CREATE TABLE "node_shares"');
    expect(migration).not.toContain('CREATE TABLE "share_links"');
  });
});

describe('per-key settings assembly and diff', () => {
  const at = (iso: string) => new Date(iso);

  test('assemble hides the sentinel and reports its version', () => {
    const assembled = assembleSettingsObject([
      { key: 'general.language', value: 'cs', version: 3, updatedAt: at('2026-12-30T10:00:00Z') },
      { key: SETTINGS_VERSION_KEY, value: 7, version: 7, updatedAt: at('2026-12-30T11:00:00Z') },
    ]);
    expect(assembled?.data).toEqual({ 'general.language': 'cs' });
    expect(assembled?.version).toBe(7);
    expect(assembled?.updatedAt.toISOString()).toBe('2026-12-30T11:00:00.000Z');
    expect(assembleSettingsObject([])).toBeNull();
    expect(
      assembleSettingsObject([
        { key: SETTINGS_VERSION_KEY, value: 1, version: 1, updatedAt: at('2026-12-30T10:00:00Z') },
      ]),
    ).toBeNull();
  });

  test('diff upserts only changed/new keys and deletes absent keys', () => {
    const diff = diffSettingsObject(
      new Map<string, unknown>([
        ['a', 1],
        ['b', { x: [1, 2] }],
        ['gone', true],
      ]),
      { a: 1, b: { x: [1, 3] }, c: 'new' },
    );
    expect(diff.upserts).toEqual([
      { key: 'b', value: { x: [1, 3] } },
      { key: 'c', value: 'new' },
    ]);
    expect(diff.deletes).toEqual(['gone']);
    expect(diffSettingsObject(new Map([['a', 1]]), { a: 1 })).toEqual({
      upserts: [],
      deletes: [],
    });
  });
});

describe('migration 0068 carries transform + RLS verbatim', () => {
  test('transform and workspace-settings RLS ride the migration exactly once', () => {
    expect(migration.split(SETTINGS_LAYOUTS_TRANSFORM_SQL.trim())).toHaveLength(2);
    expect(migration.split(WORKSPACE_SETTINGS_RLS_SQL.trim())).toHaveLength(2);
    expect(migration.split('-- data-migration:')).toHaveLength(2);
    for (const policy of WORKSPACE_SETTINGS_RLS_POLICIES) {
      expect(WORKSPACE_SETTINGS_RLS_SQL).toContain(policy);
    }
  });

  test('transform explodes the blob, seeds the sentinel, names the Default layout', () => {
    expect(SETTINGS_LAYOUTS_TRANSFORM_SQL).toContain('jsonb_each(s."data")');
    expect(SETTINGS_LAYOUTS_TRANSFORM_SQL).toContain(SETTINGS_VERSION_KEY);
    expect(SETTINGS_LAYOUTS_TRANSFORM_SQL).toContain('"name" = \'Default\'');
    expect(SETTINGS_LAYOUTS_TRANSFORM_SQL).toContain('layouts_user_name_lower_idx');
  });
});
