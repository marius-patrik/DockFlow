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

  test('ON CONFLICT DO UPDATE SET is one writer, not a table named set', () => {
    const result = auditDbWriters(schema, [
      {
        file: 'upsert.ts',
        src: 'await db.execute(sql`insert into widgets (id) values (1) on conflict (id) do update set name = excluded.name`);',
      },
    ]);
    expect(result.errors).toEqual([]);
    expect(result.writerCount).toBe(1);
    expect(result.writersByClass.scoped).toBe(1);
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

import {
  shouldStageBulkInsert,
  stagedBulkInsert,
} from '../../../packages/server/src/db/staged-bulk-insert';
import { shouldCoalesceDocUpdate } from '../../../packages/server/src/doc-log';

describe('stagedBulkInsert (§19 unlogged staging)', () => {
  test('below threshold routes to the direct insert', async () => {
    expect(shouldStageBulkInsert(999, 1000)).toBe(false);
    expect(shouldStageBulkInsert(1000, 1000)).toBe(true);
    const db = { execute: async () => ({}), insert: () => ({ values: async () => {} }) };
    const inserted = await stagedBulkInsert(
      db as never,
      { table: 'diagrams', columns: ['user_id'], rows: [{ user_id: 'u1' }], threshold: 10 },
      async () => 1,
    );
    expect(inserted).toBe(1);
  });

  test('at threshold stages in bounded chunks then lands with one insert-select', async () => {
    const queries: string[] = [];
    const db = {
      execute: async (query: unknown) => {
        queries.push(JSON.stringify(query));
        return {};
      },
      insert: () => ({ values: async () => {} }),
    };
    const rows = [1, 2, 3].map((n) => ({ user_id: 'u1', name: `d${n}`, code: 'x' }));
    const inserted = await stagedBulkInsert(
      db as never,
      { table: 'diagrams', columns: ['user_id', 'name', 'code'], rows, threshold: 2, chunkSize: 2 },
      async () => 0,
    );
    expect(inserted).toBe(3);
    // drop, create temp, 2 staging chunks, insert-select, drop
    expect(queries).toHaveLength(6);
    expect(queries.join(' ')).toContain('create temp table');
    expect(queries.join(' ')).toContain('jsonb_populate_recordset');
  });

  test('staging runs on one session via the handle transaction', async () => {
    // Temp tables are session-scoped: pooled executes must not split
    // create/stage/land/drop across connections.
    const outer: string[] = [];
    const inner: string[] = [];
    const session = {
      execute: async (query: unknown) => {
        inner.push(JSON.stringify(query));
        return {};
      },
      insert: () => ({ values: async () => {} }),
    };
    const db = {
      execute: async (query: unknown) => {
        outer.push(JSON.stringify(query));
        return {};
      },
      insert: () => ({ values: async () => {} }),
      transaction: async <T>(run: (tx: typeof session) => Promise<T>) => run(session),
    };
    const rows = [{ user_id: 'u1' }, { user_id: 'u2' }];
    const inserted = await stagedBulkInsert(
      db as never,
      { table: 'diagrams', columns: ['user_id'], rows, threshold: 2 },
      async () => 0,
    );
    expect(inserted).toBe(2);
    expect(outer).toEqual([]);
    expect(inner).toHaveLength(5);
  });

  test('unsafe identifiers refuse with the value named', async () => {
    const db = { execute: async () => ({}), insert: () => ({ values: async () => {} }) };
    await expect(
      stagedBulkInsert(
        db as never,
        { table: 'diagrams; drop table users', columns: ['user_id'], rows: [] },
        async () => 0,
      ),
    ).rejects.toThrow('stagedBulkInsert table must be a plain identifier');
  });
});

describe('shouldCoalesceDocUpdate (§19 coalescing)', () => {
  const last = new Date('2026-12-30T10:00:00.000Z');
  test('unnamed save inside the window coalesces; named and zero-window append', () => {
    expect(
      shouldCoalesceDocUpdate({
        lastAppendAt: last,
        now: new Date(last.getTime() + 500),
        coalesceMs: 1000,
      }),
    ).toBe(true);
    expect(
      shouldCoalesceDocUpdate({
        lastAppendAt: last,
        now: new Date(last.getTime() + 500),
        name: 'milestone',
        coalesceMs: 1000,
      }),
    ).toBe(false);
    expect(
      shouldCoalesceDocUpdate({
        lastAppendAt: last,
        now: new Date(last.getTime() + 500),
        coalesceMs: 0,
      }),
    ).toBe(false);
    expect(
      shouldCoalesceDocUpdate({
        lastAppendAt: last,
        now: new Date(last.getTime() + 1500),
        coalesceMs: 1000,
      }),
    ).toBe(false);
    expect(shouldCoalesceDocUpdate({ lastAppendAt: null, now: last, coalesceMs: 1000 })).toBe(
      false,
    );
  });
});
