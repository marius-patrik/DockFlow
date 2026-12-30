import { describe, expect, test } from 'bun:test';
import { listNodeAncestors } from '../../../packages/server/src/list-node-ancestors';
import { listNodeSubtree } from '../../../packages/server/src/list-node-subtree';
import { moveNode } from '../../../packages/server/src/move-node';
import { nodeTreeRowFromDb } from '../../../packages/server/src/node-tree-row-from-db';

/**
 * Folder tree over `nodes` (database.md §1): adjacency list +
 * recursive CTE + cycle guard. The CTE walks and the move
 * transaction run against real PostgreSQL in db-wiring-smoke;
 * here the fail-closed input validation and row mapping that
 * guard them.
 */

const NODE_ID = '0192f3a0-0000-7000-8000-000000000001';

describe('nodes tree validation (database.md §1)', () => {
  test('empty owner and non-uuid ids fail closed before any query', async () => {
    const db = {} as never;
    await expect(listNodeSubtree(db, { ownerId: ' ', rootId: NODE_ID })).rejects.toThrow(
      'ownerId must not be empty',
    );
    await expect(listNodeSubtree(db, { ownerId: 'u1', rootId: 'not-a-uuid' })).rejects.toThrow(
      'rootId must be a uuid',
    );
    await expect(listNodeAncestors(db, { ownerId: 'u1', nodeId: '' })).rejects.toThrow(
      'nodeId must be a uuid',
    );
    await expect(
      moveNode(db, { ownerId: 'u1', nodeId: NODE_ID, newParentId: 'x' }),
    ).rejects.toThrow('newParentId must be a uuid');
  });

  test('moving a node under itself is a cycle refusal, no query needed', async () => {
    const result = await moveNode({} as never, {
      ownerId: 'u1',
      nodeId: NODE_ID,
      newParentId: NODE_ID,
    });
    expect(result).toEqual({ moved: false, reason: 'cycle' });
  });

  test('CTE rows map to typed tree rows with depth and trash stamp', () => {
    const trashedAt = new Date('2026-12-29T00:00:00.000Z');
    expect(
      nodeTreeRowFromDb({
        id: NODE_ID,
        parent_id: null,
        kind: 'folder',
        name: 'Projects',
        depth: 0,
        version: 3,
        deleted_at: null,
      }),
    ).toEqual({
      id: NODE_ID,
      parentId: null,
      kind: 'folder',
      name: 'Projects',
      depth: 0,
      version: 3,
      deletedAt: null,
    });
    const child = nodeTreeRowFromDb({
      id: NODE_ID,
      parent_id: NODE_ID,
      kind: 'document',
      name: 'Notes',
      depth: '2',
      version: '1',
      deleted_at: trashedAt.toISOString(),
    });
    expect(child.depth).toBe(2);
    expect(child.version).toBe(1);
    expect(child.deletedAt).toEqual(trashedAt);
  });

  test('malformed CTE rows fail closed instead of rendering garbage', () => {
    expect(() => nodeTreeRowFromDb({ id: 42, kind: 'folder', name: 'x' })).toThrow(
      'malformed tree row',
    );
  });
});
