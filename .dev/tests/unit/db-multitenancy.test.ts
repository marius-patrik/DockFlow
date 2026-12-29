import { describe, expect, test } from 'bun:test';
import {
  evaluateNodeAncestry,
  type NodeAncestorRow,
  NodePermissionCache,
} from '../../../packages/server/src/node-permissions';
import {
  assertWorkspaceDataTable,
  redactExportRow,
  WORKSPACE_DATA_TABLES,
  WORKSPACE_ERASURE_EXPLICIT_TABLES,
  workspaceErasureRefusal,
} from '../../../packages/server/src/workspace-data';

/** database.md §2: multi-tenancy isolation remainder. */

const WS = '11111111-1111-7111-8111-111111111111';
const OTHER_WS = '22222222-2222-7222-8222-222222222222';

function node(partial: Partial<NodeAncestorRow>): NodeAncestorRow {
  return {
    id: 'node-1',
    parentId: null,
    workspaceId: WS,
    ownerId: 'owner-1',
    deletedAt: null,
    depth: 0,
    ...partial,
  };
}

describe('workspace export/erasure registry', () => {
  test('covers search chunks and satellite tables, audit survives erasure', () => {
    expect(WORKSPACE_DATA_TABLES).toContain('search_chunks');
    expect(WORKSPACE_DATA_TABLES).toContain('nodes');
    expect(WORKSPACE_DATA_TABLES).toContain('file_versions');
    expect(WORKSPACE_DATA_TABLES).toContain('doc_versions');
    expect(new Set(WORKSPACE_DATA_TABLES).size).toBe(WORKSPACE_DATA_TABLES.length);
    // Audit trail is exported but never hard-deleted by erasure.
    expect(WORKSPACE_ERASURE_EXPLICIT_TABLES).not.toContain('audit_events');
    expect(WORKSPACE_ERASURE_EXPLICIT_TABLES).toContain('outbox_events');
  });

  test('table identifiers are allowlisted fail-closed', () => {
    expect(assertWorkspaceDataTable('nodes')).toBe('nodes');
    expect(() => assertWorkspaceDataTable('user')).toThrow();
    expect(() => assertWorkspaceDataTable('nodes; drop table user')).toThrow();
  });

  test('export redacts secret and derived columns, keeps tenant data', () => {
    expect(
      redactExportRow({
        id: 1,
        name: 'db',
        password_encrypted: 'ciphertext',
        token: 'share-token',
        token_hash: 'hash',
        credential_item_id: 'item',
        search_vector: "'db':1",
        workspace_id: WS,
      }),
    ).toEqual({ id: 1, name: 'db', workspace_id: WS });
  });

  test('erasure guard: owner + shared + exact slug only', () => {
    const base = { role: 'owner', kind: 'shared', slug: 'team', confirmSlug: 'team' };
    expect(workspaceErasureRefusal(base)).toBeNull();
    expect(workspaceErasureRefusal({ ...base, role: 'admin' })).toBe('not-owner');
    expect(workspaceErasureRefusal({ ...base, role: null })).toBe('not-owner');
    expect(workspaceErasureRefusal({ ...base, kind: 'personal' })).toBe('personal-workspace');
    expect(workspaceErasureRefusal({ ...base, confirmSlug: 'Team' })).toBe('slug-mismatch');
  });
});

describe('inherited node permissions', () => {
  const chain = [
    node({ id: 'doc', parentId: 'folder', depth: 0 }),
    node({ id: 'folder', parentId: null, depth: 1 }),
  ];

  test('owner and member resolve through ancestors', () => {
    expect(
      evaluateNodeAncestry({
        chain,
        userId: 'owner-1',
        expectedWorkspaceId: WS,
        membershipRole: null,
      }),
    ).toMatchObject({ role: 'owner', reason: 'owner' });
    expect(
      evaluateNodeAncestry({
        chain,
        userId: 'member-1',
        expectedWorkspaceId: WS,
        membershipRole: 'admin',
      }),
    ).toMatchObject({ role: 'admin', reason: 'member' });
    expect(
      evaluateNodeAncestry({
        chain,
        userId: 'outsider',
        expectedWorkspaceId: WS,
        membershipRole: null,
      }),
    ).toMatchObject({ role: null, reason: 'not-member' });
  });

  test('cross-workspace ancestor and workspace mismatch fail closed', () => {
    const crossed = [
      chain[0] as NodeAncestorRow,
      node({ id: 'folder', workspaceId: OTHER_WS, depth: 1 }),
    ];
    expect(
      evaluateNodeAncestry({
        chain: crossed,
        userId: 'owner-1',
        expectedWorkspaceId: WS,
        membershipRole: 'owner',
      }),
    ).toMatchObject({ role: null, reason: 'cross-workspace-ancestor' });
    expect(
      evaluateNodeAncestry({
        chain,
        userId: 'owner-1',
        expectedWorkspaceId: OTHER_WS,
        membershipRole: 'owner',
      }),
    ).toMatchObject({ role: null, workspaceId: null, reason: 'workspace-mismatch' });
  });

  test('unproven ancestry (cycle cut, missing node) fails closed', () => {
    const cut = [node({ id: 'a', parentId: 'b' }), node({ id: 'b', parentId: 'a', depth: 1 })];
    expect(
      evaluateNodeAncestry({
        chain: cut,
        userId: 'owner-1',
        expectedWorkspaceId: WS,
        membershipRole: 'owner',
      }),
    ).toMatchObject({ role: null, reason: 'cycle-or-too-deep' });
    expect(
      evaluateNodeAncestry({
        chain: [],
        userId: 'owner-1',
        expectedWorkspaceId: WS,
        membershipRole: 'owner',
      }),
    ).toMatchObject({ role: null, reason: 'node-missing' });
  });

  test('trashed ancestor is reported with the role', () => {
    const trashed = [
      chain[0] as NodeAncestorRow,
      node({ id: 'folder', depth: 1, deletedAt: new Date() }),
    ];
    expect(
      evaluateNodeAncestry({
        chain: trashed,
        userId: 'owner-1',
        expectedWorkspaceId: WS,
        membershipRole: null,
      }),
    ).toMatchObject({ role: 'owner', trashed: true });
  });
});

describe('permission-resolution cache', () => {
  const access = {
    role: 'member' as const,
    workspaceId: WS,
    trashed: false,
    reason: 'member' as const,
  };

  test('never serves across a workspace boundary', () => {
    const cache = new NodePermissionCache(1000);
    cache.set(WS, 'user-1', 'node-1', access, 0);
    expect(cache.get(WS, 'user-1', 'node-1', 10)).toEqual(access);
    expect(cache.get(OTHER_WS, 'user-1', 'node-1', 10)).toBeNull();
    expect(cache.get(WS, 'user-2', 'node-1', 10)).toBeNull();
  });

  test('TTL expiry and per-workspace invalidation', () => {
    const cache = new NodePermissionCache(1000);
    cache.set(WS, 'user-1', 'node-1', access, 0);
    expect(cache.get(WS, 'user-1', 'node-1', 1001)).toBeNull();
    cache.set(WS, 'user-1', 'node-1', access, 2000);
    cache.invalidateWorkspace(OTHER_WS);
    expect(cache.get(WS, 'user-1', 'node-1', 2100)).toEqual(access);
    cache.invalidateWorkspace(WS);
    expect(cache.get(WS, 'user-1', 'node-1', 2100)).toBeNull();
  });

  test('unproven resolutions are not cached', () => {
    const cache = new NodePermissionCache(1000);
    cache.set(WS, 'user-1', 'node-1', { ...access, role: null, workspaceId: null }, 0);
    expect(cache.get(WS, 'user-1', 'node-1', 10)).toBeNull();
  });
});
