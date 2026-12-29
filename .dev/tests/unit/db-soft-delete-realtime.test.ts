import { describe, expect, test } from 'bun:test';
import {
  nodeTrashCutoff,
  purgeExpiredTrashedNodes,
  restoreNode,
  trashNode,
} from '../../../packages/server/src/node-trash';
import {
  createOutboxDedupe,
  listOutboxAfter,
  outboxSubscriberCount,
  relayOutboxOnce,
  relayOutboxToSubscribers,
  subscribeOutbox,
} from '../../../packages/server/src/outbox-relay';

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
    const selects = [
      [{ id: 'n1', parentId: null, name: 'Budget' }],
      [{ id: 'n2' }],
    ];
    const db = {
      select: () => chain(selects.shift()),
      update: () => {
        throw new Error('conflict must not update');
      },
    };
    expect(await restoreNode(db as never, { ownerId: 'u1', nodeId: 'n1' })).toEqual({
      restored: false,
      reason: 'name-conflict',
      conflictId: 'n2',
    });
  });

  test('restore clears deleted_at when free; live rows report not-trashed', async () => {
    const capture: ChainCapture = {};
    const selects = [[{ id: 'n1', parentId: 'p1', name: 'Budget' }], []];
    const db = {
      select: () => chain(selects.shift()),
      update: () => chain([{ id: 'n1' }], capture),
    };
    expect(await restoreNode(db as never, { ownerId: 'u1', nodeId: 'n1' })).toEqual({
      restored: true,
    });
    expect(capture.set).toMatchObject({ deletedAt: null });
    const live = { select: () => chain([]) };
    expect(await restoreNode(live as never, { ownerId: 'u1', nodeId: 'n1' })).toEqual({
      restored: false,
      reason: 'not-trashed',
    });
  });

  test('purge deletes only the bounded expired batch, oldest first', async () => {
    const capture: ChainCapture = {};
    const db = {
      select: () => chain([{ id: 'old-1' }, { id: 'old-2' }], capture),
      delete: () => chain([{ id: 'old-1' }, { id: 'old-2' }]),
    };
    const now = new Date('2026-12-29T00:00:00Z');
    const result = await purgeExpiredTrashedNodes(db as never, {
      now,
      retentionDays: 30,
      limit: 2,
    });
    expect(result).toEqual({ purged: 2, cutoff: new Date('2026-11-29T00:00:00Z') });
    expect(capture.limit).toBe(2);
    expect(nodeTrashCutoff(now, 30)).toEqual(new Date('2026-11-29T00:00:00Z'));
    expect(() => nodeTrashCutoff(now, 0)).toThrow('node-trash:');
    const empty = { select: () => chain([]) };
    expect((await purgeExpiredTrashedNodes(empty as never, { now })).purged).toBe(0);
  });
});

describe('outbox relay (§22)', () => {
  test('claims pending rows skip-locked, stamps delivered, retries failures', async () => {
    const capture: ChainCapture = {};
    const sets: Record<string, unknown>[] = [];
    const events = [
      { id: 1, topic: 'workspace.member.changed' },
      { id: 2, topic: 'blob.uploaded' },
    ];
    const tx = {
      select: () => chain(events, capture),
      update: () => {
        const inner: ChainCapture = {};
        const builder = chain([], inner) as { set: (set: Record<string, unknown>) => unknown };
        const originalSet = builder.set;
        builder.set = (set: Record<string, unknown>) => {
          sets.push(set);
          return originalSet(set);
        };
        return builder;
      },
    };
    const db = { transaction: (run: (tx: unknown) => unknown) => run(tx) };
    const seen: number[] = [];
    const result = await relayOutboxOnce(
      db as never,
      (event) => {
        seen.push(event.id);
        if (event.id === 2) throw new Error('consumer down');
      },
      { limit: 500 },
    );
    expect(result).toEqual({ claimed: 2, delivered: 1, failed: 1 });
    expect(seen).toEqual([1, 2]);
    expect(capture.limit).toBe(100);
    expect(capture.forArgs).toEqual(['update', { skipLocked: true }]);
    expect(sets[0]).toHaveProperty('deliveredAt');
    expect(sets[1]).toHaveProperty('attempts');
  });

  test('no subscribers leaves events pending; a subscriber receives them', async () => {
    const untouched = {
      transaction: () => {
        throw new Error('must not claim without a consumer');
      },
    };
    expect(outboxSubscriberCount()).toBe(0);
    expect(await relayOutboxToSubscribers(untouched as never)).toEqual({
      claimed: 0,
      delivered: 0,
      failed: 0,
    });
    const received: string[] = [];
    const unsubscribe = subscribeOutbox((event) => {
      received.push(event.topic);
    });
    try {
      const tx = {
        select: () => chain([{ id: 7, topic: 'mcp.write' }]),
        update: () => chain([]),
      };
      const db = { transaction: (run: (tx: unknown) => unknown) => run(tx) };
      expect(await relayOutboxToSubscribers(db as never)).toEqual({
        claimed: 1,
        delivered: 1,
        failed: 0,
      });
      expect(received).toEqual(['mcp.write']);
    } finally {
      unsubscribe();
    }
    expect(outboxSubscriberCount()).toBe(0);
  });

  test('catch-up pages by id cursor and reports the next cursor', async () => {
    const capture: ChainCapture = {};
    const db = { select: () => chain([{ id: 11 }, { id: 12 }], capture) };
    const page = await listOutboxAfter(db as never, { afterId: 10, limit: 2, userId: 'u1' });
    expect(page.events.map((event) => event.id)).toEqual([11, 12]);
    expect(page.nextCursor).toBe(12);
    const short = { select: () => chain([{ id: 13 }]) };
    const shortPage = await listOutboxAfter(short as never, { afterId: 12, limit: 2 });
    expect(shortPage.nextCursor).toBeNull();
    await expect(listOutboxAfter(db as never, { afterId: -1 })).rejects.toThrow('outbox-relay:');
  });

  test('consumer dedupe claims each id once and evicts oldest past capacity', () => {
    const dedupe = createOutboxDedupe(2);
    expect([dedupe.claim(1), dedupe.claim(1), dedupe.claim(2), dedupe.claim(3)]).toEqual([
      true,
      false,
      true,
      true,
    ]);
    // 1 was evicted by 3, so a very late redelivery claims again:
    // capacity is the documented redelivery window.
    expect(dedupe.claim(1)).toBe(true);
    expect(() => createOutboxDedupe(0)).toThrow('outbox-relay:');
  });
});
