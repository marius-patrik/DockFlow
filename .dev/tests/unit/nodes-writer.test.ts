import { describe, expect, test } from 'bun:test';
import { legacyNodeId } from '../../../packages/server/src/legacy-node-id';
import { planNodeIdentity } from '../../../packages/server/src/plan-node-identity';
import { removeNodeIdentity } from '../../../packages/server/src/remove-node-identity';
import { syncNodeIdentity } from '../../../packages/server/src/sync-node-identity';
import { trashNodeIdentity } from '../../../packages/server/src/trash-node-identity';
import { trashedNodeSourceIds } from '../../../packages/server/src/trashed-node-source-ids';

/**
 * Nodes writer switch-over (#298): writers and the backfill converge on
 * the same deterministic identity row; sync upserts, delete removes.
 */

describe('nodes writer planning (#298)', () => {
  test('plan carries the deterministic id the backfill computes', () => {
    const planned = planNodeIdentity({
      ownerId: 'u1',
      kind: 'sheet',
      sourceId: 42,
      name: 'Budget',
    });
    expect(planned).toEqual({
      id: legacyNodeId('u1', 'sheet', 42),
      ownerId: 'u1',
      parentId: null,
      kind: 'sheet',
      name: 'Budget',
      version: 1,
      deletedAt: null,
    });
  });

  test('every backfill kind plans a distinct identity', () => {
    const kinds = ['document', 'diagram', 'slide', 'sheet', 'vector', 'cad', 'blender'] as const;
    const ids = kinds.map(
      (kind) => planNodeIdentity({ ownerId: 'u1', kind, sourceId: 1, name: 'x' }).id,
    );
    expect(new Set(ids).size).toBe(kinds.length);
  });

  test('invalid identity input fails closed', () => {
    expect(() =>
      planNodeIdentity({ ownerId: ' ', kind: 'sheet', sourceId: 1, name: 'x' }),
    ).toThrow();
    expect(() =>
      planNodeIdentity({ ownerId: 'u1', kind: 'sheet', sourceId: -1, name: 'x' }),
    ).toThrow();
  });
});

describe('nodes writer execution (#298)', () => {
  test('sync upserts by id and returns the node id', async () => {
    const calls: { values?: unknown; conflict?: unknown } = {};
    // Sync runs in a transaction: sibling lock, existing-row scope
    // read, live sibling names, then the upsert. The scope read
    // answers first (no existing row), the sibling read second
    // (one live sibling already named Flow, so allocation suffixes).
    let selects = 0;
    const tx = {
      execute: () => Promise.resolve(),
      select: () => ({
        from: () => ({
          where: () => {
            selects += 1;
            return selects === 1
              ? { limit: () => Promise.resolve([]) }
              : Promise.resolve([{ name: 'Flow' }]);
          },
        }),
      }),
      insert: () => ({
        values: (values: unknown) => {
          calls.values = values;
          return {
            onConflictDoUpdate: (conflict: unknown) => {
              calls.conflict = conflict;
              return Promise.resolve();
            },
          };
        },
      }),
    };
    const db = { transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(tx) };
    const id = await syncNodeIdentity(db as never, {
      ownerId: 'u1',
      kind: 'diagram',
      sourceId: 7,
      name: 'Flow',
    });
    expect(id).toBe(legacyNodeId('u1', 'diagram', 7));
    expect(calls.values).toMatchObject({ id, ownerId: 'u1', kind: 'diagram', name: 'Flow (2)' });
    // Sync never clears a trash stamp: only restore un-trashes.
    expect(calls.conflict).toMatchObject({ set: { name: 'Flow (2)' } });
    expect((calls.conflict as { set: Record<string, unknown> }).set.deletedAt).toBeUndefined();
  });

  test('trash upserts the identity stamped deleted, keeping the source row', async () => {
    const calls: { values?: unknown; conflict?: unknown } = {};
    const db = {
      insert: () => ({
        values: (values: unknown) => {
          calls.values = values;
          return {
            onConflictDoUpdate: (conflict: unknown) => {
              calls.conflict = conflict;
              return Promise.resolve();
            },
          };
        },
      }),
    };
    const now = new Date('2026-12-30T00:00:00Z');
    const id = await trashNodeIdentity(
      db as never,
      { ownerId: 'u1', kind: 'sheet', sourceId: 42, name: 'Budget' },
      now,
    );
    expect(id).toBe(legacyNodeId('u1', 'sheet', 42));
    expect(calls.values).toMatchObject({ id, kind: 'sheet', name: 'Budget', deletedAt: now });
    expect(calls.conflict).toMatchObject({ set: { name: 'Budget', updatedAt: now } });
  });

  test('trashed source ids map node rows back to kind source ids', async () => {
    const trashedId = legacyNodeId('u1', 'diagram', 7);
    const db = {
      select: () => ({
        from: () => ({
          where: () => Promise.resolve([{ id: trashedId }]),
        }),
      }),
    };
    expect(
      await trashedNodeSourceIds(db as never, {
        ownerId: 'u1',
        kind: 'diagram',
        sourceIds: [7, 8],
      }),
    ).toEqual(new Set([7]));
    expect(
      await trashedNodeSourceIds(db as never, { ownerId: 'u1', kind: 'diagram', sourceIds: [] }),
    ).toEqual(new Set());
  });

  test('remove deletes by deterministic id and reports the outcome', async () => {
    const db = {
      delete: () => ({
        where: () => ({
          returning: () => Promise.resolve([{ id: legacyNodeId('u1', 'cad', 3) }]),
        }),
      }),
    };
    expect(await removeNodeIdentity(db as never, { ownerId: 'u1', kind: 'cad', sourceId: 3 })).toBe(
      true,
    );
    const empty = {
      delete: () => ({ where: () => ({ returning: () => Promise.resolve([]) }) }),
    };
    expect(
      await removeNodeIdentity(empty as never, { ownerId: 'u1', kind: 'cad', sourceId: 3 }),
    ).toBe(false);
  });
});
