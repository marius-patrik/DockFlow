import type { WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import type { NodeAccess, NodeAncestorRow } from './node-permissions';

/**
 * Pure evaluation of one ancestor chain (node first, root last).
 * `expectedWorkspaceId` is the workspace the caller asked about: a
 * node living elsewhere is indistinguishable from missing.
 */
export function evaluateNodeAncestry(input: {
  chain: readonly NodeAncestorRow[];
  userId: string;
  expectedWorkspaceId: string;
  membershipRole: WorkspaceRole | null;
}): NodeAccess {
  const { chain, userId, expectedWorkspaceId, membershipRole } = input;
  const node = chain[0];
  if (!node) {
    return { role: null, workspaceId: null, trashed: false, reason: 'node-missing' };
  }
  const trashed = chain.some((row) => row.deletedAt !== null);
  // Legacy unstamped nodes (workspace_id null, pre-contract rows the
  // stamp trigger has not reached) are owner-only: the owner keeps
  // access so existing flows survive, but membership of the asked
  // workspace proves nothing about an unstamped node, so nobody else
  // resolves a role until the row is stamped.
  const legacyUnstamped = node.workspaceId === null;
  if (!legacyUnstamped && node.workspaceId !== expectedWorkspaceId) {
    return { role: null, workspaceId: null, trashed, reason: 'workspace-mismatch' };
  }
  const seen = new Set<string>();
  for (const [index, row] of chain.entries()) {
    if (seen.has(row.id)) {
      return { role: null, workspaceId: node.workspaceId, trashed, reason: 'cycle-or-too-deep' };
    }
    seen.add(row.id);
    const foreignAncestor = legacyUnstamped
      ? row.workspaceId !== null && row.workspaceId !== expectedWorkspaceId
      : row.workspaceId !== node.workspaceId;
    if (foreignAncestor) {
      return {
        role: null,
        workspaceId: node.workspaceId,
        trashed,
        reason: 'cross-workspace-ancestor',
      };
    }
    const next = chain[index + 1];
    if (next && row.parentId !== next.id) {
      return { role: null, workspaceId: node.workspaceId, trashed, reason: 'cycle-or-too-deep' };
    }
  }
  const root = chain[chain.length - 1];
  if (root && root.parentId !== null) {
    // Chain ended before a root: cycle cut by the CTE path guard or
    // depth cap — either way the ancestry is unproven.
    return { role: null, workspaceId: node.workspaceId, trashed, reason: 'cycle-or-too-deep' };
  }
  if (node.ownerId === userId) {
    return {
      role: 'owner',
      workspaceId: legacyUnstamped ? expectedWorkspaceId : node.workspaceId,
      trashed,
      reason: 'owner',
    };
  }
  if (legacyUnstamped) {
    // workspaceId null keeps this denial out of the cache: stamping
    // the node into the asked workspace must take effect immediately.
    return { role: null, workspaceId: null, trashed, reason: 'not-member' };
  }
  if (membershipRole) {
    return { role: membershipRole, workspaceId: node.workspaceId, trashed, reason: 'member' };
  }
  return { role: null, workspaceId: node.workspaceId, trashed, reason: 'not-member' };
}
