import type { WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import { sql } from 'drizzle-orm';
import { evaluateNodeAncestry } from './evaluate-node-ancestry';
import {
  NODE_ANCESTOR_DEPTH_CAP,
  type NodeAccess,
  type NodeAncestorRow,
  type NodePermissionCache,
  nodePermissionCache,
  type SqlExecutor,
} from './node-permissions';

/**
 * Resolve effective node access through the real database: recursive
 * ancestor walk (path-array cycle guard + depth cap) plus the
 * caller's membership role, evaluated fail-closed above.
 */
export async function resolveNodeAccess(
  tx: SqlExecutor,
  input: { workspaceId: string; nodeId: string; userId: string },
  cache: NodePermissionCache = nodePermissionCache,
): Promise<NodeAccess> {
  const cached = cache.get(input.workspaceId, input.userId, input.nodeId);
  if (cached) return cached;
  const chainResult = await tx.execute(sql`
    with recursive chain as (
      select id, parent_id, workspace_id, owner_id, deleted_at, 0 as depth, array[id] as path
      from nodes where id = ${input.nodeId}
      union all
      select n.id, n.parent_id, n.workspace_id, n.owner_id, n.deleted_at,
             c.depth + 1, c.path || n.id
      from nodes n
      join chain c on n.id = c.parent_id
      where not n.id = any(c.path) and c.depth < ${NODE_ANCESTOR_DEPTH_CAP}
    )
    select id, parent_id, workspace_id, owner_id, deleted_at, depth
    from chain order by depth
  `);
  const chain: NodeAncestorRow[] = chainResult.rows.map((row) => ({
    id: String(row.id),
    parentId: row.parent_id === null ? null : String(row.parent_id),
    workspaceId: row.workspace_id === null ? null : String(row.workspace_id),
    ownerId: String(row.owner_id),
    deletedAt: (row.deleted_at as string | Date | null) ?? null,
    depth: Number(row.depth ?? 0),
  }));
  let membershipRole: WorkspaceRole | null = null;
  if (chain[0]?.workspaceId === input.workspaceId && chain[0].ownerId !== input.userId) {
    const memberResult = await tx.execute(sql`
      select role from workspace_members
      where workspace_id = ${input.workspaceId} and user_id = ${input.userId}
      limit 1
    `);
    const role = memberResult.rows[0]?.role;
    membershipRole = role === 'owner' || role === 'admin' || role === 'member' ? role : null;
  }
  const access = evaluateNodeAncestry({
    chain,
    userId: input.userId,
    expectedWorkspaceId: input.workspaceId,
    membershipRole,
  });
  cache.set(input.workspaceId, input.userId, input.nodeId, access);
  return access;
}
