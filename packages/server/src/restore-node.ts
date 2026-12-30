import { nodes } from '@dockflow/client/db/schema';
import { and, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { nodePermissionCache } from './node-permissions';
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
  const [trashed] = await db
    .select({ id: nodes.id, parentId: nodes.parentId, name: nodes.name })
    .from(nodes)
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)),
    )
    .limit(1);
  if (!trashed) return { restored: false, reason: 'not-trashed' };
  const parentMatch =
    trashed.parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, trashed.parentId);
  const [conflict] = await db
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
  if (conflict) return { restored: false, reason: 'name-conflict', conflictId: conflict.id };
  const now = input.now ?? new Date();
  const restored = await db
    .update(nodes)
    .set({ deletedAt: null, updatedAt: now, version: sql`${nodes.version} + 1` })
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)),
    )
    .returning({ id: nodes.id, workspaceId: nodes.workspaceId });
  if (restored[0]?.workspaceId) nodePermissionCache.invalidateWorkspace(restored[0].workspaceId);
  return restored.length > 0 ? { restored: true } : { restored: false, reason: 'not-trashed' };
}
