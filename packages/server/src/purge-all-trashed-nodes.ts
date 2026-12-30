import { nodes } from '@dockflow/client/db/schema';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { type Db, NODE_TRASH_PURGE_MAX_BATCH, type NodePurgeCascade } from './node-trash';
import { purgeNodeIds } from './node-trash-purge-node-ids';
import { requireOwner } from './node-trash-require-owner';

/** Empty the owner's trash: every trashed root, bounded per call. */
export async function purgeAllTrashedNodes(
  db: Db,
  input: { ownerId: string; limit?: number },
): Promise<NodePurgeCascade> {
  requireOwner(input.ownerId);
  const limit = Math.min(
    NODE_TRASH_PURGE_MAX_BATCH,
    Math.max(1, Math.trunc(input.limit ?? NODE_TRASH_PURGE_MAX_BATCH)),
  );
  const trashed = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(and(eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)))
    .orderBy(asc(nodes.deletedAt), asc(nodes.id))
    .limit(limit);
  return purgeNodeIds(
    db,
    trashed.map((row) => row.id),
  );
}
