import { describe, expect, test } from 'bun:test';
import { assertWorkspaceDataTable } from '../../../packages/server/src/assert-workspace-data-table';
import { evaluateNodeAncestry } from '../../../packages/server/src/evaluate-node-ancestry';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import {
  type NodeAncestorRow,
  NodePermissionCache,
} from '../../../packages/server/src/node-permissions';
import { planAccountErasure } from '../../../packages/server/src/plan-account-erasure';
import { redactExportRow } from '../../../packages/server/src/redact-export-row';
import {
  WORKSPACE_DATA_TABLES,
  WORKSPACE_ERASURE_EXPLICIT_TABLES,
} from '../../../packages/server/src/workspace-data';
import { workspaceErasureRefusal } from '../../../packages/server/src/workspace-erasure-refusal';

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
    // Audit trail is exported but never hard-deleted by erasure: the
    // explicit erasure set is exactly these satellite tables.
    expect(WORKSPACE_ERASURE_EXPLICIT_TABLES).toEqual([
      'file_versions',
      'media_derivatives',
      'doc_updates',
      'doc_versions',
      'conversation_participants',
      'node_shares',
      'share_links',
      'sheet_cells',
      'sheet_tabs',
      'node_comments',
      'tags',
      'documents',
      'sheets',
      'node_tags',
      'outbox_events',
    ]);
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

describe('account erasure planning', () => {
  const personal = {
    id: 'ws-personal',
    slug: 'personal',
    kind: 'personal',
    ownerId: 'user-1',
    memberIds: ['user-1'],
  };
  const soleShared = {
    id: 'ws-sole',
    slug: 'sole',
    kind: 'shared',
    ownerId: 'user-1',
    memberIds: ['user-1'],
  };
  const team = {
    id: 'ws-team',
    slug: 'team',
    kind: 'shared',
    ownerId: 'user-1',
    memberIds: ['user-1', 'user-2'],
  };
  const neighbours = {
    id: 'ws-neighbours',
    slug: 'neighbours',
    kind: 'shared',
    ownerId: 'user-2',
    memberIds: ['user-2', 'user-1'],
  };
  const base = {
    userId: 'user-1',
    email: 'One@Example.com',
    confirmEmail: 'one@example.com',
    effectiveRole: 'member',
    otherAccountCount: 1,
    workspaces: [personal, soleShared, neighbours],
  };

  test('personal and sole-member workspaces erase, memberships leave', () => {
    expect(planAccountErasure(base)).toEqual({
      plan: {
        eraseWorkspaceIds: ['ws-personal', 'ws-sole'],
        transfers: [],
        leaveWorkspaceIds: ['ws-neighbours'],
      },
    });
  });

  test('shared workspace with neighbours refuses without a transfer', () => {
    const result = planAccountErasure({ ...base, workspaces: [personal, team] });
    expect(result).toEqual({
      refusals: [{ code: 'shared-workspace-owner', workspaceId: 'ws-team', slug: 'team' }],
    });
  });

  test('personal workspace with other members refuses, never erases neighbours', () => {
    const result = planAccountErasure({
      ...base,
      workspaces: [{ ...personal, memberIds: ['user-1', 'user-2'] }],
    });
    expect(result).toEqual({
      refusals: [{ code: 'shared-workspace-owner', workspaceId: 'ws-personal', slug: 'personal' }],
    });
  });

  test('shared workspace transfers to an existing member', () => {
    const result = planAccountErasure({
      ...base,
      workspaces: [personal, team],
      transfers: [{ workspaceId: 'ws-team', toUserId: 'user-2' }],
    });
    expect(result).toEqual({
      plan: {
        eraseWorkspaceIds: ['ws-personal'],
        transfers: [{ workspaceId: 'ws-team', toUserId: 'user-2' }],
        leaveWorkspaceIds: [],
      },
    });
  });

  test('transfer to a non-member, self, or unknown workspace refuses', () => {
    for (const transfer of [
      { workspaceId: 'ws-team', toUserId: 'user-9' },
      { workspaceId: 'ws-team', toUserId: 'user-1' },
    ]) {
      const result = planAccountErasure({
        ...base,
        workspaces: [personal, team],
        transfers: [transfer],
      });
      expect('refusals' in result && result.refusals.map((r) => r.code)).toContain(
        'transfer-target-not-member',
      );
    }
    const unknown = planAccountErasure({
      ...base,
      transfers: [{ workspaceId: 'ws-nope', toUserId: 'user-2' }],
    });
    expect(unknown).toEqual({
      refusals: [{ code: 'transfer-unknown-workspace', workspaceId: 'ws-nope' }],
    });
  });

  test('email re-type and install-owner guards fail closed', () => {
    expect(planAccountErasure({ ...base, confirmEmail: 'other@example.com' })).toEqual({
      refusals: [{ code: 'email-mismatch' }],
    });
    expect(planAccountErasure({ ...base, effectiveRole: 'owner' })).toEqual({
      refusals: [{ code: 'install-owner' }],
    });
    // Sole account on the install may erase itself.
    const sole = planAccountErasure({
      ...base,
      effectiveRole: 'owner',
      otherAccountCount: 0,
      workspaces: [personal],
    });
    expect(sole).toEqual({
      plan: { eraseWorkspaceIds: ['ws-personal'], transfers: [], leaveWorkspaceIds: [] },
    });
  });

  test('erasure and export are MCP confirmation-gated', () => {
    expect(classifyTool('admin.eraseMyAccount', 'mutation')).toBe('gated');
    expect(classifyTool('admin.eraseMyAccountAsync', 'mutation')).toBe('gated');
    expect(classifyTool('workspaces.erase', 'mutation')).toBe('gated');
    expect(classifyTool('workspaces.exportData', 'mutation')).toBe('gated');
    expect(classifyTool('admin.accountErasurePreview', 'query')).toBe('read');
  });
});
