import { describe, expect, test } from 'bun:test';
import { legacyNodeId } from '../../../packages/server/src/legacy-node-id';
import { planNodeBackfill } from '../../../packages/server/src/plan-node-backfill';

const at = new Date('2026-12-29T00:00:00Z');

describe('nodes backfill planning (#298)', () => {
  test('legacy node ids are deterministic and scoped by owner and kind', () => {
    const id = legacyNodeId('u1', 'diagram', 7);
    expect(id).toBe(legacyNodeId('u1', 'diagram', 7));
    expect(id).not.toBe(legacyNodeId('u2', 'diagram', 7));
    expect(id).not.toBe(legacyNodeId('u1', 'sheet', 7));
    expect(id).not.toBe(legacyNodeId('u1', 'diagram', 8));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  test('invalid owner or source id fails closed', () => {
    expect(() => legacyNodeId(' ', 'diagram', 1)).toThrow();
    expect(() => legacyNodeId('u1', 'diagram', -1)).toThrow();
    expect(() => legacyNodeId('u1', 'diagram', 1.5)).toThrow();
  });

  test('plan dedupes by node id and carries name and timestamps', () => {
    const rows = [
      { id: 1, ownerId: 'u1', name: 'Flow', createdAt: at, updatedAt: at },
      { id: 1, ownerId: 'u1', name: 'Flow again', createdAt: at, updatedAt: at },
      { id: 2, ownerId: 'u1', name: 'Other', createdAt: at, updatedAt: at },
    ];
    const planned = planNodeBackfill([{ kind: 'diagram', rows }]);
    expect(planned).toHaveLength(2);
    expect(planned[0]).toMatchObject({
      id: legacyNodeId('u1', 'diagram', 1),
      ownerId: 'u1',
      parentId: null,
      kind: 'diagram',
      name: 'Flow',
      version: 1,
      createdAt: at,
    });
  });
});
