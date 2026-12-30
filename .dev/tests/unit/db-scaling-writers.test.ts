import { describe, expect, test } from 'bun:test';
import path from 'node:path';
import { batchedInsert } from '../../../packages/server/src/db/batched-insert';
import { LEGACY_NON_WORKSPACE_TABLES } from '../../scripts/db-audit';
import { auditDbWriters, loadDbWriterSources } from '../../scripts/db-writer-audit';

/**
 * database.md §19: writer inventory / shard-readiness audit and the
 * batched bulk-insert writer. Positive measured outcomes only.
 */
const root = path.join(import.meta.dir, '..', '..', '..');

const schema = [
  {
    file: 'schema.ts',
    src: [
      `export const widgets = pgTable('widgets', { id: uuidv7PrimaryKey(), workspaceId: workspaceIdColumn() });`,
      `export const gadgets = pgTable('gadgets', { id: uuidv7PrimaryKey(), workspaceId: workspaceIdColumn() });`,
      `export const userSettings = pgTable('user_settings', { userId: text('user_id') });`,
      `export const blobs = pgTable('blobs', { sha256: text('sha256') });`,
    ].join('\n'),
  },
];

describe('writer inventory audit (§19)', () => {
  test('classifies scoped, legacy and exempt writers; names cross-shard surface', () => {
    const result = auditDbWriters(schema, [
      {
        file: 'writers.ts',
        src: [
          'await db.insert(widgets).values(row);',
          'await tx.update(userSettings).set(row);',
          'await db.insert(blobs).values(row);',
          'await db.select().from(widgets).innerJoin(blobs, eq(widgets.id, blobs.sha256));',
          'await db.transaction(async (tx) => { await tx.insert(widgets); await tx.insert(gadgets); });',
        ].join('\n'),
      },
    ]);
    expect(result.errors).toEqual([]);
    expect(result.writerCount).toBe(5);
    expect(result.writersByClass).toEqual({ scoped: 3, legacy: 1, exempt: 1 });
    expect(result.legacyWriterTables).toEqual(['user_settings']);
    expect(result.crossShardJoins).toEqual(['writers.ts: join blobs (exempt)']);
    expect(result.crossTableTransactions).toEqual(['writers.ts: gadgets + widgets']);
    expect(result.shardReadiness).toEqual({
      ready: false,
      missing: ['composite-fk:workspace_id', 'workspace_id:user_settings'],
    });
  });

  test('unresolved writer and raw-SQL targets fail closed, named', () => {
    const result = auditDbWriters(schema, [
      {
        file: 'mystery.ts',
        src: [
          'await db.insert(mysteryTable).values(row);',
          'await db.execute(sql`insert into mystery_rows (id) values (1)`);',
          'await db.execute(sql`update widgets set name = ' + '$' + '{name}`);',
        ].join('\n'),
      },
    ]);
    expect(result.writerCount).toBe(1);
    expect(result.errors).toEqual([
      `mystery.ts: unresolved writer target 'mysteryTable' — name the table or expand the dynamic map so the shard key is auditable (database.md §19)`,
      `mystery.ts: raw-SQL writer targets unknown table 'mystery_rows' — shard key unauditable (database.md §19)`,
    ]);
    expect(result.shardReadiness.ready).toBe(false);
    expect(result.shardReadiness.missing).toContain(
      `unresolved:mystery.ts: unresolved writer target 'mysteryTable' — name the table or expand the dynamic map so the shard key is auditable (database.md §19)`,
    );
  });

  test('dynamic table map expands to its concrete tables', () => {
    const result = auditDbWriters(schema, [
      {
        file: 'purge.ts',
        src: [
          'const SOURCE_TABLES = { widget: widgets, gadget: gadgets } as const;',
          'const table = SOURCE_TABLES[kind];',
          'await tx.delete(table).where(eq(table.id, id));',
        ].join('\n'),
      },
    ]);
    expect(result.errors).toEqual([]);
    expect(result.writerCount).toBe(2);
    expect(result.dynamicWriters).toEqual(['purge.ts: dynamic table expands to widgets, gadgets']);
  });

  test('shard-ready when every table is scoped and composite FKs exist', () => {
    const readySchema = [
      {
        file: 'schema.ts',
        src:
          `export const widgets = pgTable('widgets', { id: uuidv7PrimaryKey(), ` +
          `workspaceId: workspaceIdColumn() }, (table) => [` +
          `foreignKey({ columns: [table.workspaceId], foreignColumns: [workspaces.id] })]);`,
      },
    ];
    const result = auditDbWriters(readySchema, [
      { file: 'w.ts', src: 'await db.insert(widgets).values(row);' },
    ]);
    expect(result.shardReadiness).toEqual({ ready: true, missing: [] });
  });

  test('real tree: every writer classified, legacy writers inside the ratchet', () => {
    const { schemaSources, serverSources } = loadDbWriterSources(root);
    const result = auditDbWriters(schemaSources, serverSources);
    expect(result.errors).toEqual([]);
    expect(result.writerCount).toBe(
      result.writersByClass.scoped + result.writersByClass.legacy + result.writersByClass.exempt,
    );
    expect(result.writersByClass.scoped).toBeGreaterThan(200);
    expect(result.legacyWriterTables).toEqual([...LEGACY_NON_WORKSPACE_TABLES].sort());
    expect(result.shardReadiness.missing).toContain('composite-fk:workspace_id');
    expect(result.shardReadiness.missing).toHaveLength(LEGACY_NON_WORKSPACE_TABLES.length + 1);
  });
});

describe('batchedInsert (§19 write scaling)', () => {
  test('inserts bounded sequential chunks and returns the row count', async () => {
    const chunks: number[][] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const db = {
      insert: (_table: string) => ({
        values: async (rows: number[]) => {
          inFlight++;
          maxInFlight = Math.max(maxInFlight, inFlight);
          await Promise.resolve();
          chunks.push(rows);
          inFlight--;
        },
      }),
    };
    const inserted = await batchedInsert(db, 'widgets', [1, 2, 3, 4, 5], 2);
    expect(inserted).toBe(5);
    expect(chunks).toEqual([[1, 2], [3, 4], [5]]);
    expect(maxInFlight).toBe(1);
  });

  test('empty input inserts nothing and returns zero', async () => {
    let calls = 0;
    const db = {
      insert: (_table: string) => ({
        values: async (_rows: number[]) => {
          calls++;
        },
      }),
    };
    expect(await batchedInsert(db, 'widgets', [])).toBe(0);
    expect(calls).toBe(0);
  });

  test('invalid chunk size is refused with the value named', async () => {
    const db = { insert: (_table: string) => ({ values: async (_rows: number[]) => {} }) };
    await expect(batchedInsert(db, 'widgets', [1], 0)).rejects.toThrow(
      'batchedInsert chunkSize must be a positive integer, got 0',
    );
  });
});
