import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableConfig, pgTable, text } from 'drizzle-orm/pg-core';
import * as schema from '../../../packages/server/src/db/schema';
import { agentMessages } from '../../../packages/server/src/db/tables/agent-messages';
import { diagrams } from '../../../packages/server/src/db/tables/diagrams';
import { videoBookmarks } from '../../../packages/server/src/db/tables/video-bookmarks';
import {
  isUuidv7,
  uuidv7,
  uuidv7ExpandColumn,
  uuidv7PrimaryKey,
  uuidv7TimestampMs,
} from '../../../packages/server/src/db/uuidv7';
import {
  UUIDV7_EXPAND_TABLES,
  uuidv7ExpandConvergenceStatements,
  uuidv7ExpandSql,
} from '../../../packages/server/src/db/uuidv7-expand-sql';
import { auditDbSources, LEGACY_SERIAL_TABLES } from '../../scripts/db-audit';

/**
 * Issue #305: UUIDv7 for new user-visible tables. The 32 remaining
 * serial PKs are a ratchet (allowlist in .dev/scripts/db-audit.ts) that
 * only shrinks; new tables use uuidv7PrimaryKey().
 */
describe('uuidv7 helper', () => {
  test('deterministic vector: 48-bit ms + version 7 + variant 10', () => {
    expect(uuidv7({ now: 1_700_000_000_000, randomBytes: new Uint8Array(16).fill(0xff) })).toBe(
      '018bcfe5-6800-7fff-bfff-ffffffffffff',
    );
    expect(uuidv7({ now: 0, randomBytes: new Uint8Array(16) })).toBe(
      '00000000-0000-7000-8000-000000000000',
    );
  });

  test('generated ids are valid v7, unique, and time-sortable', () => {
    const ids = Array.from({ length: 100 }, () => uuidv7());
    for (const id of ids) expect(isUuidv7(id)).toBe(true);
    expect(new Set(ids).size).toBe(100);
    const earlier = uuidv7({ now: 1_700_000_000_000 });
    const later = uuidv7({ now: 1_700_000_001_000 });
    expect(earlier < later).toBe(true);
    expect(uuidv7TimestampMs(later)).toBe(1_700_000_001_000);
  });

  test('rejects v4 and malformed ids', () => {
    expect(isUuidv7('018bcfe5-6800-4fff-bfff-ffffffffffff')).toBe(false);
    expect(isUuidv7('018bcfe5-6800-7fff-0fff-ffffffffffff')).toBe(false);
    expect(isUuidv7('not-a-uuid')).toBe(false);
    expect(uuidv7TimestampMs('not-a-uuid')).toBeNull();
  });

  test('rejects out-of-range timestamp and wrong random length', () => {
    expect(() => uuidv7({ now: -1 })).toThrow(RangeError);
    expect(() => uuidv7({ now: 2 ** 48 })).toThrow(RangeError);
    expect(() => uuidv7({ now: 1.5 })).toThrow(RangeError);
    expect(() => uuidv7({ randomBytes: new Uint8Array(8) })).toThrow(RangeError);
  });

  test('uuidv7PrimaryKey is a uuid PK defaulting to a fresh v7', () => {
    const widgets = pgTable('widgets', {
      id: uuidv7PrimaryKey(),
      userId: text('user_id').notNull(),
    });
    expect(widgets.id.columnType).toBe('PgUUID');
    expect(widgets.id.primary).toBe(true);
    expect(widgets.id.name).toBe('id');
    const generated = widgets.id.defaultFn?.();
    expect(typeof generated).toBe('string');
    expect(isUuidv7(generated as string)).toBe(true);
  });
});

const table = (name: string, idLine: string) => ({
  file: 'schema.ts',
  src: `
export const ${name} = pgTable(
  '${name}',
  {
    ${idLine}
    workspaceId: workspaceIdColumn(),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('${name}_workspace_idx').on(table.workspaceId),
    index('${name}_user_idx').on(table.userId),
  ],
);
`,
});

describe('db-audit UUIDv7 ratchet', () => {
  test('legacy serial table passes; ratchet is exactly 32', () => {
    expect(LEGACY_SERIAL_TABLES.length).toBe(32);
    expect(new Set(LEGACY_SERIAL_TABLES).size).toBe(32);
    const result = auditDbSources(
      [table('diagrams', "id: serial('id').primaryKey(),")],
      ['diagrams'],
    );
    expect(result.errors).toEqual([]);
    expect(result.serialCount).toBe(1);
  });

  test('new serial / bigserial table fails with the helper named', () => {
    for (const kind of ['serial', 'bigserial', 'smallserial']) {
      const result = auditDbSources([table('widgets', `id: ${kind}('id').primaryKey(),`)], []);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors.join('\n')).toContain('uuidv7PrimaryKey()');
      expect(result.errors.join('\n')).toContain('do not add to the allowlist');
    }
  });

  test('swapping a migrated table for a new serial table still fails', () => {
    // Net serial count unchanged (1) — the allowlist, not just the
    // count, is the ratchet.
    const result = auditDbSources(
      [table('widgets', "id: serial('id').primaryKey(),")],
      ['diagrams'],
    );
    expect(result.errors.join('\n')).toContain('widgets: new serial PK forbidden');
    expect(result.errors.join('\n')).toContain('diagrams: stale LEGACY_SERIAL_TABLES');
  });

  test('bare uuid PK (defaultRandom = v4) fails; uuidv7PrimaryKey passes', () => {
    const v4 = auditDbSources(
      [table('widgets', "id: uuid('id').primaryKey().defaultRandom(),")],
      [],
    );
    expect(v4.errors.join('\n')).toContain('must be UUIDv7');
    const v7 = auditDbSources([table('widgets', 'id: uuidv7PrimaryKey(),')], []);
    expect(v7.errors).toEqual([]);
    expect(v7.serialCount).toBe(0);
  });

  test('plain text column before an FK column is not itself an FK; unindexed FK still fails', () => {
    const src = `
export const grants = pgTable(
  'grants',
  {
    id: uuidv7PrimaryKey(),
    workspaceId: workspaceIdColumn(),
    host: text('host').notNull(),
    pathPrefix: text('path_prefix').notNull(),
    grantedBy: text('granted_by')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('grants_workspace_idx').on(table.workspaceId),
    index('grants_granted_by_idx').on(table.grantedBy),
  ],
);
`;
    expect(auditDbSources([{ file: 'schema.ts', src }], []).errors).toEqual([]);
    const unindexed = src.replace(
      "index('grants_granted_by_idx').on(table.grantedBy)",
      "index('grants_host_idx').on(table.host)",
    );
    expect(auditDbSources([{ file: 'schema.ts', src: unindexed }], []).errors).toEqual([
      'grants: FK column grantedBy has no index starting with it',
    ]);
    const uniqueFk = unindexed.replace(
      '.notNull()\n      .references(() => user.id',
      '.notNull()\n      .unique()\n      .references(() => user.id',
    );
    expect(auditDbSources([{ file: 'schema.ts', src: uniqueFk }], []).errors).toEqual([]);
  });

  test('workspaceIdColumn() FK needs a workspace-first index (§6)', () => {
    const src = `
export const widgets = pgTable(
  'widgets',
  {
    id: uuidv7PrimaryKey(),
    workspaceId: workspaceIdColumn(),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('widgets_workspace_idx').on(table.workspaceId, table.userId),
    index('widgets_user_idx').on(table.userId),
  ],
);
`;
    expect(auditDbSources([{ file: 'schema.ts', src }], []).errors).toEqual([]);
    // workspace_id second in a composite does not satisfy the RLS
    // policy-column rule; the helper FK was invisible to the audit
    // before this gate.
    const second = src.replace(
      "index('widgets_workspace_idx').on(table.workspaceId, table.userId)",
      "index('widgets_workspace_idx').on(table.userId, table.workspaceId)",
    );
    expect(auditDbSources([{ file: 'schema.ts', src: second }], []).errors).toEqual([
      'widgets: workspace_id column workspaceId has no index starting with it ' +
        '(RLS policy column, database.md §6)',
    ]);
  });

  test('composite PK / unique constraint first column counts as indexed', () => {
    const src = `
export const members = pgTable(
  'members',
  {
    workspaceId: workspaceIdColumn(),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    service: text('service').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    unique('members_user_service_unique').on(table.userId, table.service),
  ],
);
`;
    expect(auditDbSources([{ file: 'schema.ts', src }], []).errors).toEqual([]);
  });

  test('real schema: 32/32 legacy serial PKs, zero errors', () => {
    const dir = path.resolve(import.meta.dir, '../../../packages/server/src/db');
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
    expect(result.serialCount).toBe(32);
    expect(result.tableCount).toBeGreaterThan(32);
  });
});

/** Parsed SQL: statements split on breakpoints, whitespace-normalised. */
function sqlStatements(sql: string): string[] {
  return sql
    .replace(/--[^\n]*/g, '')
    .split(/--> statement-breakpoint|;\s*(?=\n|$)/)
    .map((statement) => statement.replace(/\s+/g, ' ').trim())
    .filter((statement) => statement.length > 0);
}

describe('serial -> UUIDv7 expand phase (row 67)', () => {
  // The exact statement sequence of an expand migration: add the
  // nullable column, backfill it, index it. The contract phase owns
  // every destructive step, so this sequence is the whole migration.
  const statementVerbs = (sql: string): string[] =>
    sql
      .replace(/--[^\n]*/g, '')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean)
      .map(
        (statement) =>
          statement.match(/^(ALTER TABLE|CREATE UNIQUE INDEX|[A-Z]+)/)?.[1] ?? statement,
      );
  const expandVerbs = ['ALTER TABLE', 'UPDATE', 'CREATE UNIQUE INDEX'];
  test('expand SQL adds, backfills and indexes uuid_id, keeping the serial PK', () => {
    const statements = sqlStatements(uuidv7ExpandSql('video_bookmarks'));
    expect(statements.map((statement) => statement.split(' ').slice(0, 2).join(' '))).toEqual([
      'ALTER TABLE',
      'UPDATE "video_bookmarks"',
      'CREATE UNIQUE',
    ]);
    expect(statements[0]).toBe(
      'ALTER TABLE "video_bookmarks" ADD COLUMN IF NOT EXISTS "uuid_id" uuid',
    );
    expect(statements[1]).toContain('WHERE "uuid_id" IS NULL');
    expect(statements[2]).toBe(
      'CREATE UNIQUE INDEX IF NOT EXISTS "video_bookmarks_uuid_id_idx" ON "video_bookmarks" ("uuid_id")',
    );
    expect(statementVerbs(uuidv7ExpandSql('video_bookmarks'))).toEqual(expandVerbs);
  });

  test('backfill hex assembly yields a v7 id timestamped from created_at', () => {
    // Mirror the SQL substr assembly in JS: 12 hex ms + version 7 +
    // random hex + variant + random hex.
    const createdMs = 1_700_000_000_123;
    const hex = createdMs.toString(16).padStart(12, '0') + '0123456789abcdef0123'.slice(0, 20);
    const assembled =
      `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7${hex.slice(13, 16)}` +
      `-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
    expect(isUuidv7(assembled)).toBe(true);
    expect(uuidv7TimestampMs(assembled)).toBe(createdMs);
  });

  test('expand SQL rejects non-identifier table/column names', () => {
    expect(() => uuidv7ExpandSql('video_bookmarks; DROP TABLE user')).toThrow(RangeError);
    expect(() => uuidv7ExpandSql('video_bookmarks', 'created_at"')).toThrow(RangeError);
  });

  test('uuidv7ExpandColumn mints a fresh v7 and stays nullable', () => {
    const widgets = pgTable('widgets', {
      id: uuidv7PrimaryKey(),
      uuidId: uuidv7ExpandColumn(),
      userId: text('user_id').notNull(),
    });
    expect(widgets.uuidId.columnType).toBe('PgUUID');
    expect(widgets.uuidId.name).toBe('uuid_id');
    expect(widgets.uuidId.notNull).toBe(false);
    expect(isUuidv7(String(widgets.uuidId.defaultFn?.()))).toBe(true);
  });

  test('video_bookmarks carries the expand column beside its serial PK', () => {
    expect(videoBookmarks.id.columnType).toBe('PgSerial');
    expect(videoBookmarks.id.primary).toBe(true);
    expect(videoBookmarks.uuidId.columnType).toBe('PgUUID');
    expect(isUuidv7(String(videoBookmarks.uuidId.defaultFn?.()))).toBe(true);
    const migration = readFileSync(
      path.resolve(
        import.meta.dir,
        '../../../packages/server/src/db/migrations/0014_video_bookmarks_uuidv7_expand.sql',
      ),
      'utf8',
    );
    // The checked-in migration is exactly the generated expand SQL,
    // statement for statement.
    expect(sqlStatements(migration)).toEqual(sqlStatements(uuidv7ExpandSql('video_bookmarks')));
  });

  test('chat_messages contract: UUIDv7 PK + sender_id (§12)', () => {
    expect(agentMessages.id.columnType).toBe('PgUUID');
    expect(agentMessages.id.primary).toBe(true);
    expect(agentMessages.id.notNull).toBe(true);
    expect(isUuidv7(String(agentMessages.id.defaultFn?.()))).toBe(true);
    expect(agentMessages.senderId.columnType).toBe('PgText');
    expect(agentMessages.senderId.notNull).toBe(true);
    // Expand migration 0022 stays the generated expand SQL, verbatim.
    const migration = readFileSync(
      path.resolve(
        import.meta.dir,
        '../../../packages/server/src/db/migrations/0022_chat_messages_uuidv7_expand.sql',
      ),
      'utf8',
    );
    expect(sqlStatements(migration)).toEqual(sqlStatements(uuidv7ExpandSql('chat_messages')));
  });

  test('diagrams carries the expand column beside its serial PK', () => {
    expect(diagrams.id.columnType).toBe('PgSerial');
    expect(diagrams.id.primary).toBe(true);
    expect(diagrams.uuidId.columnType).toBe('PgUUID');
    expect(diagrams.uuidId.notNull).toBe(false);
    expect(isUuidv7(String(diagrams.uuidId.defaultFn?.()))).toBe(true);
    const migration = readFileSync(
      path.resolve(
        import.meta.dir,
        '../../../packages/server/src/db/migrations/0023_diagrams_uuidv7_expand.sql',
      ),
      'utf8',
    );
    // The checked-in migration is exactly the generated expand SQL,
    // statement for statement.
    expect(sqlStatements(migration)).toEqual(sqlStatements(uuidv7ExpandSql('diagrams')));
    const verbs = sqlStatements(migration).map((statement) => statement.split(' ')[0]);
    expect(verbs).toEqual(['ALTER', 'UPDATE', 'CREATE']);
  });
});

describe('db-audit PK-name bypasses (PLAN row 14, §12)', () => {
  test('serial PK renamed off id still hits the ratchet', () => {
    const result = auditDbSources(
      [table('widgets', "widgetId: serial('widget_id').primaryKey(),")],
      [],
    );
    expect(result.serialCount).toBe(1);
    expect(result.errors.join('\n')).toContain('widgets: new serial PK forbidden');
  });

  test('legacy table keeps passing with a renamed serial PK column', () => {
    const result = auditDbSources(
      [table('diagrams', "diagramId: serial('diagram_id').primaryKey(),")],
      ['diagrams'],
    );
    expect(result.errors).toEqual([]);
    expect(result.serialCount).toBe(1);
  });

  test('uuid PK renamed off id must still be UUIDv7', () => {
    const result = auditDbSources(
      [table('widgets', "widgetId: uuid('widget_id').primaryKey().defaultRandom(),")],
      [],
    );
    expect(result.errors.join('\n')).toContain("widgets: uuid('widget_id') PK must be UUIDv7");
  });

  test('integer identity PK is a sequential id and fails', () => {
    const result = auditDbSources(
      [table('widgets', "id: integer('id').generatedAlwaysAsIdentity().primaryKey(),")],
      [],
    );
    expect(result.errors.join('\n')).toContain("widgets: integer PK 'id' forbidden");
  });

  test('non-PK serial seq and uuid FK columns are not PK bypasses', () => {
    const src = `
export const widgets = pgTable(
  'widgets',
  {
    id: uuidv7PrimaryKey(),
    workspaceId: workspaceIdColumn(),
    seq: serial('seq').notNull(),
    parentId: uuid('parent_id'),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('widgets_workspace_idx').on(table.workspaceId),
    index('widgets_user_idx').on(table.userId),
  ],
);
`;
    expect(auditDbSources([{ file: 'schema.ts', src }], []).errors).toEqual([]);
  });
});

describe('serial -> UUIDv7 expand complete (migration 0043)', () => {
  test('expand registry is exactly the 32-table legacy ratchet', () => {
    expect(UUIDV7_EXPAND_TABLES.map(({ table }) => table).sort()).toEqual(
      [...LEGACY_SERIAL_TABLES].sort(),
    );
    // music_history backfills from played_at (no created_at); every
    // other table from created_at.
    expect(
      UUIDV7_EXPAND_TABLES.filter(({ timestampColumn }) => timestampColumn !== 'created_at'),
    ).toEqual([{ table: 'music_history', timestampColumn: 'played_at' }]);
  });

  test('every legacy table schema carries the expand column + unique index', () => {
    // Parsed drizzle config for every exported table, by SQL name:
    // the expand column is a real uuid column and its unique index
    // covers exactly that column (not a spelling in source text).
    const configs = new Map<string, ReturnType<typeof getTableConfig>>();
    for (const value of Object.values(schema)) {
      try {
        const config = getTableConfig(value as never);
        if (config?.name) configs.set(config.name, config);
      } catch {
        // Non-table exports (enums, relations, helpers) have no config.
      }
    }
    expect([...configs.keys()].sort()).toEqual(
      expect.arrayContaining(UUIDV7_EXPAND_TABLES.map(({ table }) => table)),
    );
    for (const { table } of UUIDV7_EXPAND_TABLES) {
      const config = configs.get(table);
      const uuidId = config?.columns.find((column) => column.name === 'uuid_id');
      expect(uuidId?.columnType, table).toBe('PgUUID');
      const index = config?.indexes.find((entry) => entry.config.name === `${table}_uuid_id_idx`);
      expect(index?.config.unique, table).toBe(true);
      expect(
        index?.config.columns.map((column) => (column as { name: string }).name),
        table,
      ).toEqual(['uuid_id']);
    }
  });

  test('migration 0043 is exactly the generated convergence, trigger per table', () => {
    const migration = readFileSync(
      path.resolve(
        import.meta.dir,
        '../../../packages/server/src/db/migrations/0047_serial_pk_uuidv7_expand.sql',
      ),
      'utf8',
    );
    const strip = (statements: string[]) =>
      statements.map((statement) =>
        statement
          .replace(/;$/, '')
          // Namespaces (migration 0064) widened the mint function's
          // search_path; the historical migration carries the old pin.
          .replace(
            'SET search_path = app, auth, system, public, pg_temp',
            'SET search_path = public, pg_temp',
          ),
      );
    // chat_messages contracted to its UUIDv7 PK (migration 0050), so
    // the live convergence covers the remaining 32 legacy tables;
    // every generated statement is one the expand migration ran.
    const migrationStatements = new Set(strip(sqlStatements(migration)));
    for (const statement of strip(sqlStatements(uuidv7ExpandConvergenceStatements().join(';\n')))) {
      expect(migrationStatements.has(statement)).toBe(true);
    }
    const triggers = uuidv7ExpandConvergenceStatements().filter((statement) =>
      statement.startsWith('CREATE TRIGGER'),
    );
    expect(triggers).toHaveLength(32);
    for (const { table } of UUIDV7_EXPAND_TABLES) {
      expect(triggers.some((statement) => statement.includes(`"${table}_mint_uuid_id"`))).toBe(
        true,
      );
    }
  });
});
