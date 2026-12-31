import { describe, expect, test } from 'bun:test';
import { NodePermissionCache } from '../../../packages/server/src/node-permissions';
import { requireNodeReadAccess } from '../../../packages/server/src/require-node-read-access';

/**
 * database.md §2: node read paths adopt resolveNodeAccess as their
 * gate. The fake executor answers the resolver's two queries in
 * order (ancestor chain, then membership) with real row shapes.
 */

const WS = '11111111-1111-7111-8111-111111111111';
const OTHER_WS = '22222222-2222-7222-8222-222222222222';
const NODE = '33333333-3333-7333-8333-333333333333';
const FOLDER = '44444444-4444-7444-8444-444444444444';

interface ChainRowInput {
  id?: string;
  parentId?: string | null;
  workspaceId?: string | null;
  ownerId?: string;
  deletedAt?: Date | null;
  depth?: number;
}

/** Resolver row shape is snake_case SQL output; build it by name. */
function chainRow(partial: ChainRowInput): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: NODE,
    depth: 0,
  };
  const fields: [string, unknown][] = [
    ['parent_id', partial.parentId === undefined ? FOLDER : partial.parentId],
    ['workspace_id', partial.workspaceId === undefined ? WS : partial.workspaceId],
    ['owner_id', partial.ownerId ?? 'owner-1'],
    ['deleted_at', partial.deletedAt ?? null],
  ];
  for (const [key, value] of fields) row[key] = value;
  if (partial.id !== undefined) row.id = partial.id;
  if (partial.depth !== undefined) row.depth = partial.depth;
  return row;
}

const liveChain = [chainRow({}), chainRow({ id: FOLDER, parentId: null, depth: 1 })];

function fakeDb(results: Record<string, unknown>[][]) {
  const queue = [...results];
  return {
    execute: async () => ({ rows: queue.shift() ?? [] }),
  };
}

function gate(results: Record<string, unknown>[][], userId: string, workspaceId = WS) {
  return requireNodeReadAccess(
    fakeDb(results),
    { workspaceId, nodeId: NODE, userId },
    new NodePermissionCache(),
  );
}

describe('node read gate', () => {
  test('inherited member read succeeds through folder ancestry', async () => {
    const access = await gate([liveChain, [{ role: 'member' }]], 'member-1');
    expect(access).toMatchObject({ role: 'member', reason: 'member', trashed: false });
  });

  test('owner read succeeds without a membership row', async () => {
    const access = await gate([liveChain], 'owner-1');
    expect(access).toMatchObject({ role: 'owner', reason: 'owner' });
  });

  test('cross-tenant read is refused as not found', async () => {
    await expect(gate([liveChain], 'member-1', OTHER_WS)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  test('non-member of the node workspace is refused', async () => {
    await expect(gate([liveChain, []], 'outsider-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  test('trashed ancestor fails closed for member and owner', async () => {
    const trashedChain = [
      chainRow({}),
      chainRow({ id: FOLDER, parentId: null, depth: 1, deletedAt: new Date() }),
    ];
    await expect(gate([trashedChain, [{ role: 'admin' }]], 'member-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(gate([trashedChain], 'owner-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  test('foreign-workspace parent fails closed', async () => {
    const crossedChain = [
      chainRow({}),
      chainRow({ id: FOLDER, parentId: null, workspaceId: OTHER_WS, depth: 1 }),
    ];
    await expect(gate([crossedChain, [{ role: 'admin' }]], 'member-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(gate([crossedChain], 'owner-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  test('legacy unstamped node stays owner-readable, member-refused', async () => {
    const unstamped = [
      chainRow({ workspaceId: null }),
      chainRow({ id: FOLDER, parentId: null, workspaceId: null, depth: 1 }),
    ];
    const access = await gate([unstamped], 'owner-1');
    expect(access).toMatchObject({ role: 'owner', workspaceId: WS });
    // Membership is never even consulted for an unstamped node.
    await expect(gate([unstamped], 'member-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  test('missing node is refused', async () => {
    await expect(gate([[]], 'owner-1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
