import { nodes } from '@dockflow/client/db/schema';
import { and, eq, isNotNull } from 'drizzle-orm';
import { type Db, EMPTY_CASCADE, type NodePurgeCascade } from './node-trash';
import { purgeNodeIds } from './node-trash-purge-node-ids';
import { requireOwnerNode } from './node-trash-require-owner-node';

/**
 * Delete-forever for one trashed node the owner holds. Live,
 * missing or foreign nodes purge nothing — trash first, always.
 */
export async function purgeTrashedNode(
  db: Db,
  input: { ownerId: string; nodeId: string },
): Promise<NodePurgeCascade> {
  requireOwnerNode(input.ownerId, input.nodeId);
  const [trashed] = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)),
    )
    .limit(1);
  if (!trashed) return { ...EMPTY_CASCADE };
  return purgeNodeIds(db, [trashed.id]);
}
