import { describe, expect, test } from 'bun:test';
import { getTableColumns, getTableName, sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import {
  blenderScenes,
  cadDesigns,
  documentStates,
  illustratorDocuments,
  layouts,
  presentations,
  sheetWorkbooks,
  userSettings,
} from '../../../packages/server/src/db/schema';
import {
  assertReadableSchemaVersion,
  CURRENT_PAYLOAD_SCHEMA_VERSION,
  PayloadSchemaVersionError,
  readVersionedObjectPayload,
  readVersionedPayload,
} from '../../../packages/server/src/db/schema-version';

/**
 * Issue #295 (database-design D4): every jsonb document/payload table
 * carries `schema_version integer not null default 1`, and jsonb payloads
 * on the node-postgres path are single-encoded so inside-JSONB queries
 * (`->>`, `@>`) see the document, not a JSON string wrapping it.
 */

// The jsonb document tables: whole-payload blobs whose shape evolves.
// (Auxiliary jsonb columns on entity tables — music tags, agent parts,
// keychain urls — are not document payloads and are out of this slice.)
const documentTables = [
  layouts,
  userSettings,
  illustratorDocuments,
  presentations,
  sheetWorkbooks,
  blenderScenes,
  cadDesigns,
  documentStates,
];

describe('schema_version on jsonb document tables (#295)', () => {
  test('every document table has schema_version integer not null default 1', () => {
    for (const table of documentTables) {
      const column = getTableColumns(table).schemaVersion;
      expect(column, getTableName(table)).toBeDefined();
      expect(column.name).toBe('schema_version');
      expect(column.columnType).toBe('PgInteger');
      // notNull + default 1 is what makes adding the column to a live
      // table backfill-safe: existing rows read as version 1, never NULL.
      expect(column.notNull).toBe(true);
      expect(column.default).toBe(1);
    }
  });

  test('document tables are exactly the expected set (no silent drift)', () => {
    expect(documentTables.map((table) => getTableName(table)).sort()).toEqual([
      'blender_scenes',
      'cad_designs',
      'document_states',
      'illustrator_documents',
      'layouts',
      'presentations',
      'sheet_workbooks',
      'user_settings',
    ]);
  });
});

describe('inside-JSONB queries on the node-postgres path (#295)', () => {
  const dialect = new PgDialect();

  test('jsonb payload is single-encoded for the driver', () => {
    const payload = { version: 2, nested: { title: 'inside' } };
    const driverValue = layouts.state.mapToDriverValue(payload);
    // node-postgres sends this string as the jsonb parameter; Postgres
    // parses it once. If it were double-encoded, parsing once would
    // yield a string and `data->>'version'` would be NULL in the DB.
    expect(typeof driverValue).toBe('string');
    const parsed: unknown = JSON.parse(driverValue as string);
    expect(typeof parsed).toBe('object');
    expect(parsed).toEqual(payload);
  });

  test('containment + key-extraction query binds the object, not a JSON string', () => {
    const query = dialect.sqlToQuery(
      sql`select ${layouts.userId} from ${layouts}
          where ${layouts.state} @> ${{ version: 2 }}::jsonb
            and ${layouts.state} ->> 'version' = '2'
            and ${layouts.schemaVersion} >= 1`,
    );
    expect(query.sql).toContain('"layouts"."state" @> $1::jsonb');
    expect(query.sql).toContain(`"layouts"."state" ->> 'version' = '2'`);
    expect(query.sql).toContain('"layouts"."schema_version" >= 1');
    // The bound parameter stays a plain object: pg JSON.stringifies it
    // exactly once on the wire. A pre-stringified param here is the
    // double-encoding bug this test exists to catch.
    expect(query.params).toEqual([{ version: 2 }]);
  });

  test('nested inside-JSONB path query compiles against document payloads', () => {
    const query = dialect.sqlToQuery(
      sql`select ${documentStates.id} from ${documentStates}
          where ${documentStates.content} #>> '{doc,attrs,title}' = 'inside'
            and ${documentStates.settings} @> ${{ pageSetup: { size: 'A4' } }}::jsonb`,
    );
    expect(query.sql).toContain(`#>> '{doc,attrs,title}'`);
    expect(query.sql).toContain('"document_states"."settings" @> $1::jsonb');
    expect(query.params).toEqual([{ pageSetup: { size: 'A4' } }]);
  });
});

describe('migrate-on-read payload contract (#295)', () => {
  test('current version payload reads back unchanged', () => {
    const payload = { theme: 'dark', nested: { density: 2 } };
    expect(
      readVersionedObjectPayload('user_settings', CURRENT_PAYLOAD_SCHEMA_VERSION, payload),
    ).toEqual(payload);
  });

  test('old versions migrate forward step by step', () => {
    const migrated = readVersionedPayload<{ name: string; tags: string[] }>(
      'layouts',
      1,
      { name: 'main' },
      {
        1: (payload) => ({ ...(payload as object), tags: [] }),
        2: (payload) => ({ ...(payload as object), name: 'renamed' }),
      },
      3,
    );
    expect(migrated).toEqual({ name: 'renamed', tags: [] });
  });

  test('a newer-build payload is refused with table and version named', () => {
    let caught: unknown;
    try {
      readVersionedObjectPayload('layouts', CURRENT_PAYLOAD_SCHEMA_VERSION + 1, { v: 2 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(PayloadSchemaVersionError);
    expect((caught as PayloadSchemaVersionError).table).toBe('layouts');
    expect((caught as PayloadSchemaVersionError).storedVersion).toBe(
      CURRENT_PAYLOAD_SCHEMA_VERSION + 1,
    );
  });

  test('missing migrator step and invalid versions fail closed', () => {
    expect(() => readVersionedPayload('layouts', 1, {}, {}, 2)).toThrow(
      'no migrate-on-read step from version 1 to 2',
    );
    expect(() => assertReadableSchemaVersion('layouts', 0)).toThrow('integer >= 1');
    expect(() => assertReadableSchemaVersion('layouts', 1.5)).toThrow('integer >= 1');
  });

  test('non-object stored payloads are corruption, not an empty reset', () => {
    expect(() => readVersionedObjectPayload('user_settings', 1, '{"theme":"dark"}')).toThrow(
      'not a JSON object',
    );
    expect(() => readVersionedObjectPayload('user_settings', 1, ['theme'])).toThrow(
      'not a JSON object',
    );
    expect(readVersionedObjectPayload('user_settings', 1, {})).toEqual({});
  });
});
