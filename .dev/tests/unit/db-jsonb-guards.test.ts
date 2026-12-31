import { describe, expect, test } from 'bun:test';
import { getTableColumns, getTableName, is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { JSONB_SIZE_CAPS } from '../../../packages/server/src/db/jsonb-size-check';
import * as schema from '../../../packages/server/src/db/schema';

/**
 * database.md §3: every JSONB column carries a DB size-cap CHECK and
 * every JSONB-bearing table a `schema_version`; containment surfaces
 * (tags, urls, playlist membership, extended metadata) carry GIN
 * `jsonb_path_ops` indexes. Enumerated from the real schema so a new
 * JSONB column without guards fails here.
 */
const tables = Object.values(schema).filter((value) => is(value, PgTable));
const jsonbTables = tables
  .map((table) => ({
    table,
    name: getTableName(table),
    jsonbColumns: Object.values(getTableColumns(table)).filter(
      (column) => column.columnType === 'PgJsonb',
    ),
  }))
  .filter((entry) => entry.jsonbColumns.length > 0);

describe('jsonb guards (database.md §3)', () => {
  test('schema enumerates the jsonb tables', () => {
    expect(jsonbTables.length).toBe(28);
    expect(jsonbTables.reduce((sum, entry) => sum + entry.jsonbColumns.length, 0)).toBe(36);
  });

  test('every jsonb column has a size-cap CHECK', () => {
    for (const entry of jsonbTables) {
      const checks = getTableConfig(entry.table).checks.map((check) => check.name);
      for (const column of entry.jsonbColumns) {
        expect(checks, `${entry.name}.${column.name}`).toContain(
          `${entry.name}_${column.name}_size_cap`,
        );
      }
    }
  });

  test('every jsonb table has schema_version integer not null default 1 with CHECK', () => {
    for (const entry of jsonbTables) {
      const column = Object.values(getTableColumns(entry.table)).find(
        (candidate) => candidate.name === 'schema_version',
      );
      expect(column, entry.name).toBeDefined();
      expect(column?.notNull).toBe(true);
      expect(column?.default).toBe(1);
      const checks = getTableConfig(entry.table).checks.map((check) => check.name);
      expect(checks, entry.name).toContain(`${entry.name}_schema_version_positive`);
    }
  });

  test('containment surfaces carry GIN jsonb_path_ops indexes', () => {
    const gin = jsonbTables.flatMap((entry) =>
      getTableConfig(entry.table)
        .indexes.map((index) => index.config.name)
        .filter((name): name is string => Boolean(name?.endsWith('_gin_idx'))),
    );
    expect(gin.sort()).toEqual([
      'keychain_items_tags_gin_idx',
      'keychain_items_urls_gin_idx',
      'music_playlists_track_ids_gin_idx',
      'music_tracks_extended_metadata_gin_idx',
      'video_library_items_tags_gin_idx',
      'video_playlists_item_ids_gin_idx',
    ]);
  });

  test('cap tiers are ordered auxiliary < metadata < list < parts < document', () => {
    expect(JSONB_SIZE_CAPS.auxiliary).toBeLessThan(JSONB_SIZE_CAPS.metadata);
    expect(JSONB_SIZE_CAPS.metadata).toBeLessThan(JSONB_SIZE_CAPS.list);
    expect(JSONB_SIZE_CAPS.list).toBeLessThan(JSONB_SIZE_CAPS.parts);
    expect(JSONB_SIZE_CAPS.parts).toBeLessThan(JSONB_SIZE_CAPS.document);
  });
});
