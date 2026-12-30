import { and, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { nodes } from './db/schema';
import { nodePermissionCache } from './node-permissions';
import { lockNodeSiblingScope } from './node-sibling-name';
import type { Db, RestoreNodeResult } from './node-trash';
import { requireOwnerNode } from './node-trash-require-owner-node';

/**
 * Restore a trashed node. A live sibling with the same
 * case-insensitive name under the same parent is a named conflict
 * the caller surfaces; the trashed row stays trashed.
 */
export async function restoreNode(
  db: Db,
  input: { ownerId: string; nodeId: string; now?: Date },
): Promise<RestoreNodeResult> {
  requireOwnerNode(input.ownerId, input.nodeId);
  const result = await db.transaction(async (tx) => {
    // Same lock order as the sibling-name writers: the conflict
    // check and the un-trash are atomic against allocations.
    await lockNodeSiblingScope(tx, input.ownerId);
    const [trashed] = await tx
      .select({ id: nodes.id, parentId: nodes.parentId, name: nodes.name })
      .from(nodes)
      .where(
        and(
          eq(nodes.id, input.nodeId),
          eq(nodes.ownerId, input.ownerId),
          isNotNull(nodes.deletedAt),
        ),
      )
      .limit(1);
    if (!trashed) return { restored: false, reason: 'not-trashed' } as const;
    const parentMatch =
      trashed.parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, trashed.parentId);
    const [conflict] = await tx
      .select({ id: nodes.id })
      .from(nodes)
      .where(
        and(
          eq(nodes.ownerId, input.ownerId),
          parentMatch,
          ne(nodes.id, input.nodeId),
          isNull(nodes.deletedAt),
          sql`lower(${nodes.name}) = lower(${trashed.name})`,
        ),
      )
      .limit(1);
    if (conflict) {
      return { restored: false, reason: 'name-conflict', conflictId: conflict.id } as const;
    }
    const now = input.now ?? new Date();
    const restored = await tx
      .update(nodes)
      .set({ deletedAt: null, updatedAt: now, version: sql`${nodes.version} + 1` })
      .where(
        and(
          eq(nodes.id, input.nodeId),
          eq(nodes.ownerId, input.ownerId),
          isNotNull(nodes.deletedAt),
        ),
      )
      .returning({ id: nodes.id, workspaceId: nodes.workspaceId });
    return restored.length > 0
      ? ({ restored: true, workspaceId: restored[0]?.workspaceId ?? null } as const)
      : ({ restored: false, reason: 'not-trashed' } as const);
  });
  if (result.restored) {
    if (result.workspaceId) nodePermissionCache.invalidateWorkspace(result.workspaceId);
    return { restored: true };
  }
  return result;
}
