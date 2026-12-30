import { and, asc, eq, isNotNull, lt } from 'drizzle-orm';
import { nodes } from './db/schema';
import {
  type Db,
  EMPTY_CASCADE,
  NODE_TRASH_DEFAULT_RETENTION_DAYS,
  NODE_TRASH_PURGE_MAX_BATCH,
  type NodePurgeCascade,
} from './node-trash';
import { nodeTrashCutoff } from './node-trash-cutoff';
import { purgeNodeIds } from './node-trash-purge-node-ids';

/**
 * Retention purge: hard-delete at most `limit` nodes trashed before
 * the cutoff, oldest first, with the full cascade. Bounded so one
 * maintenance tick never turns into an unbounded delete; the next
 * tick continues. `purged` counts every node removed, descendants
 * included.
 */
export async function purgeExpiredTrashedNodes(
  db: Db,
  input: { now?: Date; retentionDays?: number; limit?: number; ownerId?: string } = {},
): Promise<{ purged: number; cutoff: Date; cascade: NodePurgeCascade }> {
  const cutoff = nodeTrashCutoff(
    input.now ?? new Date(),
    input.retentionDays ?? NODE_TRASH_DEFAULT_RETENTION_DAYS,
  );
  const limit = Math.min(
    NODE_TRASH_PURGE_MAX_BATCH,
    Math.max(1, Math.trunc(input.limit ?? NODE_TRASH_PURGE_MAX_BATCH)),
  );
  const expired = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(
      and(
        input.ownerId ? eq(nodes.ownerId, input.ownerId) : undefined,
        isNotNull(nodes.deletedAt),
        lt(nodes.deletedAt, cutoff),
      ),
    )
    .orderBy(asc(nodes.deletedAt), asc(nodes.id))
    .limit(limit);
  if (expired.length === 0) return { purged: 0, cutoff, cascade: { ...EMPTY_CASCADE } };
  const cascade = await purgeNodeIds(
    db,
    expired.map((row) => row.id),
  );
  return { purged: cascade.nodes, cutoff, cascade };
}
