import type { NodeShareRole } from '@dockflow/client/db/schema';
import { nodes } from '@dockflow/client/db/schema';
import type { WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import { eq } from 'drizzle-orm';
import { resolveNodeAccess } from './node-permissions';
import { effectiveNodeShareRole, shareRoleRank, strongestShareRole } from './node-sharing';
import type { requireDb } from './procedure';

/**
 * The single node permission check (database.md §1: comments, shares,
 * versions, tags and search all FK to `nodes.id`, one permission
 * check). Every node-addressed surface resolves access here instead
 * of re-deriving it: node ownership, workspace membership (through
 * the fail-closed ancestor walk in `node-permissions.ts`) and the
 * inherited share role (`node-sharing.ts`) combine strongest-wins
 * into one capability — viewer reads, commenter comments, editor
 * tags/edits, owner shares. A missing, trashed or cross-workspace
 * ancestry resolves to no capability, indistinguishable from absent.
 */

type Db = ReturnType<typeof requireDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type NodeAccessDb = Db | Tx;

export type NodeCapability = NodeShareRole;

export type NodeAction = 'read' | 'comment' | 'tag' | 'edit' | 'share';

const ACTION_MINIMUM: Record<NodeAction, NodeCapability> = {
  read: 'viewer',
  comment: 'commenter',
  tag: 'editor',
  edit: 'editor',
  share: 'owner',
};

/**
 * Workspace membership as a node capability: the workspace owner owns
 * its nodes, admins and members work in them as editors. Granting
 * less than editor to members would make shared workspaces read-only
 * for the people invited to work there; finer per-node restriction
 * is what share roles express for non-members.
 */
export function workspaceRoleCapability(role: WorkspaceRole | null): NodeCapability | null {
  if (role === 'owner') return 'owner';
  if (role === 'admin' || role === 'member') return 'editor';
  return null;
}

/** Strongest capability across ownership, membership and share paths. */
export function combineNodeCapabilities(
  capabilities: readonly (NodeCapability | null | undefined)[],
): NodeCapability | null {
  return strongestShareRole(capabilities);
}

export function nodeCapabilityAllows(
  capability: NodeCapability | null,
  action: NodeAction,
): boolean {
  return capability !== null && shareRoleRank(capability) >= shareRoleRank(ACTION_MINIMUM[action]);
}

export interface ResolvedNodeCapability {
  nodeId: string;
  workspaceId: string;
  ownerId: string;
  capability: NodeCapability | null;
}

/**
 * Resolve one user's capability on one node through the real
 * database. The ancestor walk runs first and fails closed: a cycle,
 * a cross-workspace ancestor or a trashed chain grants nothing, not
 * even through a share row. Share grants are read uncached so a
 * revoke takes effect on the next check.
 */
export async function resolveNodeCapability(
  db: NodeAccessDb,
  input: { nodeId: string; userId: string },
): Promise<ResolvedNodeCapability | null> {
  const [node] = await db
    .select({
      id: nodes.id,
      ownerId: nodes.ownerId,
      workspaceId: nodes.workspaceId,
      deletedAt: nodes.deletedAt,
    })
    .from(nodes)
    .where(eq(nodes.id, input.nodeId))
    .limit(1);
  if (!node || node.deletedAt !== null) return null;
  const access = await resolveNodeAccess(db, {
    workspaceId: node.workspaceId,
    nodeId: node.id,
    userId: input.userId,
  });
  if (
    access.trashed ||
    access.reason === 'node-missing' ||
    access.reason === 'workspace-mismatch' ||
    access.reason === 'cross-workspace-ancestor' ||
    access.reason === 'cycle-or-too-deep'
  ) {
    return {
      nodeId: node.id,
      workspaceId: node.workspaceId,
      ownerId: node.ownerId,
      capability: null,
    };
  }
  const shareRole = await effectiveNodeShareRole(db, {
    nodeId: node.id,
    userId: input.userId,
  });
  return {
    nodeId: node.id,
    workspaceId: node.workspaceId,
    ownerId: node.ownerId,
    capability: combineNodeCapabilities([
      node.ownerId === input.userId ? 'owner' : null,
      workspaceRoleCapability(access.role),
      shareRole,
    ]),
  };
}

/**
 * Resolve and require one action in a single check. Returns null on
 * any denial — callers answer NOT_FOUND so a foreign node id leaks
 * neither existence nor tenant.
 */
export async function requireNodeCapability(
  db: NodeAccessDb,
  input: { nodeId: string; userId: string; action: NodeAction },
): Promise<ResolvedNodeCapability | null> {
  const resolved = await resolveNodeCapability(db, input);
  if (!resolved || !nodeCapabilityAllows(resolved.capability, input.action)) return null;
  return resolved;
}
