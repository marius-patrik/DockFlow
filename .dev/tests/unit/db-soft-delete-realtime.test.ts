import { describe, expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import {
  docUpdates,
  docVersions,
  fileVersions,
  mediaDerivatives,
  nodes,
  searchChunks,
  sheetWorkbooks,
} from '../../../packages/server/src/db/schema';
import { legacyNodeId } from '../../../packages/server/src/legacy-node-id';
import { listOutboxAfter } from '../../../packages/server/src/list-outbox-after';
import { listTrashedNodes } from '../../../packages/server/src/list-trashed-nodes';
import { nodeTrashCutoff } from '../../../packages/server/src/node-trash-cutoff';
import { nodeTrashRetentionDays } from '../../../packages/server/src/node-trash-retention-days';
import { purgeAllTrashedNodes } from '../../../packages/server/src/purge-all-trashed-nodes';
import { purgeExpiredTrashedNodes } from '../../../packages/server/src/purge-expired-trashed-nodes';
import { purgeTrashedNode } from '../../../packages/server/src/purge-trashed-node';
import { restoreNode } from '../../../packages/server/src/restore-node';
import { trashNode } from '../../../packages/server/src/trash-node';

/**
 * PLAN rows 18 + 20 (database.md §11 soft delete, §22 realtime):
 * node trash/restore/purge transitions and the outbox relay claim,
 * catch-up cursor and consumer dedupe, against fake Drizzle chains
 * in the nodes-writer/audit-outbox test style.
 */

interface ChainCapture {
  set?: Record<string, unknown>;
  limit?: number;
  forArgs?: unknown[];
}

/** Thenable Drizzle-chain stand-in resolving to `result`. */
function chain(result: unknown, capture: ChainCapture = {}) {
  const self: Record<string, unknown> = {
    from: () => builder,
    where: () => builder,
    orderBy: () => builder,
    limit: (limit: number) => {
      capture.limit = limit;
      return builder;
    },
    for: (...args: unknown[]) => {
      capture.forArgs = args;
      return builder;
    },
    set: (set: Record<string, unknown>) => {
      capture.set = set;
      return builder;
    },
    returning: () => Promise.resolve(result),
  };
  // Drizzle builders are awaitable; graft the chain onto a promise.
  const builder = Object.assign(Promise.resolve(result), self);
  return builder;
}

describe('node trash (§11)', () => {
  test('trash stamps deleted_at on a live owner-scoped row', async () => {
    const capture: ChainCapture = {};
    const db = { update: () => chain([{ id: 'n1' }], capture) };
    const now = new Date('2026-12-29T00:00:00Z');
    expect(await trashNode(db as never, { ownerId: 'u1', nodeId: 'n1', now })).toBe(true);
    expect(capture.set).toMatchObject({ deletedAt: now, updatedAt: now });
    const missing = { update: () => chain([]) };
    expect(await trashNode(missing as never, { ownerId: 'u1', nodeId: 'n1' })).toBe(false);
    await expect(trashNode(db as never, { ownerId: ' ', nodeId: 'n1' })).rejects.toThrow(
      'node-trash:',
    );
  });

  test('restore refuses a reused live sibling name as a named conflict', async () => {
    const selects = [[{ id: 'n1', parentId: null, name: 'Budget' }], [{ id: 'n2' }]];
    const tx = {
      execute: () => Promise.resolve(),
      select: () => chain(selects.shift()),
      update: () => {
        throw new Error('conflict must not update');
      },
    };
    const db = { transaction: (run: (txArg: typeof tx) => Promise<unknown>) => run(tx) };
    expect(await restoreNode(db as never, { ownerId: 'u1', nodeId: 'n1' })).toEqual({
      restored: false,
      reason: 'name-conflict',
      conflictId: 'n2',
    });
  });

  test('restore clears deleted_at when free; live rows report not-trashed', async () => {
    const capture: ChainCapture = {};
    const selects = [[{ id: 'n1', parentId: 'p1', name: 'Budget' }], []];
    const tx = {
      execute: () => Promise.resolve(),
      select: () => chain(selects.shift()),
      update: () => chain([{ id: 'n1' }], capture),
    };
    const db = { transaction: (run: (txArg: typeof tx) => Promise<unknown>) => run(tx) };
    expect(await restoreNode(db as never, { ownerId: 'u1', nodeId: 'n1' })).toEqual({
      restored: true,
    });
    expect(capture.set).toMatchObject({ deletedAt: null });
    const liveTx = { execute: () => Promise.resolve(), select: () => chain([]) };
    const live = {
      transaction: (run: (txArg: typeof liveTx) => Promise<unknown>) => run(liveTx),
    };
    expect(await restoreNode(live as never, { ownerId: 'u1', nodeId: 'n1' })).toEqual({
      restored: false,
      reason: 'not-trashed',
    });
  });

  test('purge deletes only the bounded expired batch, oldest first', async () => {
    const capture: ChainCapture = {};
    const selects: unknown[] = [
      [{ id: 'old-1' }, { id: 'old-2' }],
      [],
      [
        { id: 'old-1', ownerId: 'u1', kind: 'folder' },
        { id: 'old-2', ownerId: 'u1', kind: 'folder' },
      ],
    ];
    const deletes: unknown[] = [[], [], [], [], [], [{ id: 'old-1' }, { id: 'old-2' }]];
    const tx = {
      execute: () => Promise.resolve({ rows: [] }),
      delete: () => chain(deletes.shift()),
    };
    const db = {
      select: () => chain(selects.shift(), capture),
      transaction: (run: (txArg: typeof tx) => Promise<unknown>) => run(tx),
    };
    const now = new Date('2026-12-29T00:00:00Z');
    const result = await purgeExpiredTrashedNodes(db as never, {
      now,
      retentionDays: 30,
      limit: 2,
    });
    expect(result.purged).toBe(2);
    expect(result.cutoff).toEqual(new Date('2026-11-29T00:00:00Z'));
    expect(result.cascade.nodes).toBe(2);
    expect(capture.limit).toBe(2);
    expect(nodeTrashCutoff(now, 30)).toEqual(new Date('2026-11-29T00:00:00Z'));
    expect(() => nodeTrashCutoff(now, 0)).toThrow('node-trash:');
    const empty = { select: () => chain([]) };
    expect((await purgeExpiredTrashedNodes(empty as never, { now })).purged).toBe(0);
  });

  test('list returns the owner trash newest first with retention config', async () => {
    const deletedAt = new Date('2026-12-29T10:00:00Z');
    const db = {
      select: () =>
        chain([
          {
            id: 'n1',
            kind: 'sheet',
            name: 'Budget',
            parentId: null,
            version: 3,
            deletedAt,
            updatedAt: deletedAt,
          },
        ]),
    };
    expect(await listTrashedNodes(db as never, { ownerId: 'u1' })).toEqual([
      {
        id: 'n1',
        kind: 'sheet',
        name: 'Budget',
        parentId: null,
        version: 3,
        deletedAt,
        updatedAt: deletedAt,
      },
    ]);
    expect(nodeTrashRetentionDays(undefined)).toBe(30);
    expect(nodeTrashRetentionDays('7')).toBe(7);
    expect(nodeTrashRetentionDays('0')).toBe(30);
    expect(nodeTrashRetentionDays('junk')).toBe(30);
  });

  test('delete-forever cascades subtree, search, versions and doc history', async () => {
    // Selects: trashed root, its child, no grandchildren, identity rows.
    const selects: unknown[] = [
      [{ id: 'root' }],
      [{ id: 'child' }],
      [],
      [
        { id: 'root', ownerId: 'u1', kind: 'folder' },
        { id: 'child', ownerId: 'u1', kind: 'folder' },
      ],
    ];
    const deletedTables: unknown[] = [];
    const deleteResults: unknown[] = [
      [{ id: 1 }, { id: 2 }],
      [{ id: 'fv1' }],
      [{ id: 'md1' }],
      [{ id: 'dv1' }],
      [{ id: 9 }],
      [{ id: 'root' }, { id: 'child' }],
    ];
    const tx = {
      execute: () => Promise.resolve({ rows: [] }),
      delete: (table: unknown) => {
        deletedTables.push(table);
        return chain(deleteResults.shift());
      },
    };
    const db = {
      select: () => chain(selects.shift()),
      transaction: (run: (txArg: typeof tx) => Promise<unknown>) => run(tx),
    };
    expect(await purgeTrashedNode(db as never, { ownerId: 'u1', nodeId: 'root' })).toEqual({
      nodes: 2,
      sourceRows: 0,
      searchChunks: 2,
      fileVersions: 1,
      mediaDerivatives: 1,
      docVersions: 1,
      docUpdates: 1,
    });
    expect(deletedTables).toEqual([
      searchChunks,
      fileVersions,
      mediaDerivatives,
      docVersions,
      docUpdates,
      nodes,
    ]);
    const live = { select: () => chain([]) };
    expect((await purgeTrashedNode(live as never, { ownerId: 'u1', nodeId: 'x' })).nodes).toBe(0);
  });

  test('empty trash purges every trashed root in one cascade', async () => {
    const selects: unknown[] = [
      [{ id: 'a' }, { id: 'b' }],
      [],
      [
        { id: 'a', ownerId: 'u1', kind: 'folder' },
        { id: 'b', ownerId: 'u1', kind: 'folder' },
      ],
    ];
    const deleteResults: unknown[] = [[], [], [], [], [], [{ id: 'a' }, { id: 'b' }]];
    const tx = {
      execute: () => Promise.resolve({ rows: [] }),
      delete: () => chain(deleteResults.shift()),
    };
    const db = {
      select: () => chain(selects.shift()),
      transaction: (run: (txArg: typeof tx) => Promise<unknown>) => run(tx),
    };
    expect((await purgeAllTrashedNodes(db as never, { ownerId: 'u1' })).nodes).toBe(2);
  });

  test('purge hard-deletes the kind source row behind the identity', async () => {
    const nodeId = legacyNodeId('u1', 'sheet', 42);
    const selects: unknown[] = [
      [{ id: nodeId }],
      [],
      [{ id: nodeId, ownerId: 'u1', kind: 'sheet' }],
    ];
    const deletedTables: unknown[] = [];
    const deleteResults: unknown[] = [[{ id: 42 }], [], [], [], [], [], [{ id: nodeId }]];
    const tx = {
      execute: () => Promise.resolve({ rows: [] }),
      // Owner's sheet rows: only 42 matches the purged identity.
      select: () => chain([{ id: 42 }, { id: 43 }]),
      delete: (table: unknown) => {
        deletedTables.push(table);
        return chain(deleteResults.shift());
      },
    };
    const db = {
      select: () => chain(selects.shift()),
      transaction: (run: (txArg: typeof tx) => Promise<unknown>) => run(tx),
    };
    const cascade = await purgeTrashedNode(db as never, { ownerId: 'u1', nodeId });
    expect(cascade.nodes).toBe(1);
    expect(cascade.sourceRows).toBe(1);
    expect(deletedTables[0]).toBe(sheetWorkbooks);
    expect(deletedTables.at(-1)).toBe(nodes);
  });
});

describe('outbox catch-up (§22)', () => {
  test('catch-up pages by id cursor and reports the next cursor', async () => {
    const capture: ChainCapture = {};
    const fakeDb = (rows: unknown[]) => {
      const tx = { select: () => chain(rows, capture), execute: async () => ({ rows: [] }) };
      return { ...tx, transaction: async (run: (txArg: typeof tx) => Promise<unknown>) => run(tx) };
    };
    const db = fakeDb([{ id: 11 }, { id: 12 }]);
    const page = await listOutboxAfter(db as never, { afterId: 10, limit: 2, userId: 'u1' });
    expect(page.events.map((event) => event.id)).toEqual([11, 12]);
    expect(page.nextCursor).toBe(12);
    const short = fakeDb([{ id: 13 }]);
    const shortPage = await listOutboxAfter(short as never, { afterId: 12, limit: 2 });
    expect(shortPage.nextCursor).toBeNull();
    await expect(listOutboxAfter(db as never, { afterId: -1 })).rejects.toThrow('outbox-relay:');
  });
});

describe('kind-panel delete is trash, not hard delete (§11)', () => {
  test('kind source tables are hard-deleted only by purge paths', async () => {
    const serverSrc = join(import.meta.dir, '../../../packages/server/src');
    const files = readdirSync(serverSrc, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .map((file) => join(serverSrc, file));
    // node-trash purge (all kinds) and the CAD documents purge /
    // recovery-snapshot discard are the explicit delete-forever
    // paths; every kind panel delete trashes the node instead.
    const purgePaths = new Set(['node-trash-purge-kind-source-rows.ts', 'cad-documents.ts']);
    const scanned = files.filter((file) => !purgePaths.has(relative(serverSrc, file)));
    const contents = await Promise.all(scanned.map((file) => readFile(file, 'utf8')));
    const offenders: string[] = [];
    for (const [index, file] of scanned.entries()) {
      const rel = relative(serverSrc, file);
      let content = contents[index] ?? '';
      if (rel === 'node-trash.ts') {
        // The monolith still carries purgeKindSourceRows beside
        // trash/restore: exempt only that purge function, so a hard
        // delete anywhere else in the file still offends. Missing
        // markers leave the content whole and fail loud below.
        const start = content.indexOf('async function purgeKindSourceRows');
        const end = content.indexOf('\nasync function purgeNodeIds', start);
        if (start >= 0 && end > start) content = content.slice(0, start) + content.slice(end);
      }
      for (const match of content.matchAll(
        /\.delete\((?:documentStates|diagrams|presentations|sheetWorkbooks|illustratorDocuments|cadDesigns|blenderScenes)\)/g,
      )) {
        offenders.push(`${rel}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
