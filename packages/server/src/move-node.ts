import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import { nodes } from './db/schema';
import { listNodeAncestors } from './list-node-ancestors';
import type { Db, MoveNodeResult } from './nodes-tree';
import { requireNodeId } from './nodes-tree-require-node-id';
import { requireOwnerId } from './nodes-tree-require-owner-id';

/**
 * Reparent a live node (`newParentId: null` moves it to the
 * root). Refuses — changing nothing — when the node or the new
 * parent is missing, foreign or trashed, and when the new
 * parent is the node itself or one of its descendants.
 */
export async function moveNode(
  db: Db,
  input: { ownerId: string; nodeId: string; newParentId: string | null; now?: Date },
): Promise<MoveNodeResult> {
  const ownerId = requireOwnerId(input.ownerId);
  const nodeId = requireNodeId('nodeId', input.nodeId);
  const newParentId =
    input.newParentId === null ? null : requireNodeId('newParentId', input.newParentId);
  if (newParentId === nodeId) return { moved: false, reason: 'cycle' };
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    // Lock both rows in id order: concurrent moves touching the
    // same pair serialise instead of deadlocking.
    const lockIds = newParentId === null ? [nodeId] : [nodeId, newParentId].sort();
    const locked = await tx
      .select({ id: nodes.id, name: nodes.name, deletedAt: nodes.deletedAt })
      .from(nodes)
      .where(and(inArray(nodes.id, lockIds), eq(nodes.ownerId, ownerId)))
      .orderBy(nodes.id)
      .for('update');
    const node = locked.find((row) => row.id === nodeId);
    if (!node || node.deletedAt !== null) return { moved: false, reason: 'not-found' } as const;
    if (newParentId !== null) {
      const parent = locked.find((row) => row.id === newParentId);
      if (!parent || parent.deletedAt !== null) {
        return { moved: false, reason: 'parent-not-found' } as const;
      }
      const ancestors = await listNodeAncestors(tx as unknown as Db, {
        ownerId,
        nodeId: newParentId,
      });
      if (ancestors.some((row) => row.id === nodeId)) {
        return { moved: false, reason: 'cycle' } as const;
      }
    }
    const parentMatch =
      newParentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, newParentId);
    const [conflict] = await tx
      .select({ id: nodes.id })
      .from(nodes)
      .where(
        and(
          eq(nodes.ownerId, ownerId),
          parentMatch,
          ne(nodes.id, nodeId),
          isNull(nodes.deletedAt),
          sql`lower(${nodes.name}) = lower(${node.name})`,
        ),
      )
      .limit(1);
    if (conflict) return { moved: false, reason: 'name-conflict' } as const;
    const [updated] = await tx
      .update(nodes)
      .set({ parentId: newParentId, updatedAt: now, version: sql`${nodes.version} + 1` })
      .where(and(eq(nodes.id, nodeId), eq(nodes.ownerId, ownerId), isNull(nodes.deletedAt)))
      .returning({ version: nodes.version });
    if (!updated) return { moved: false, reason: 'not-found' } as const;
    return { moved: true, version: updated.version } as const;
  });
}
