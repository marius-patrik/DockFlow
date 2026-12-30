import { nodes } from '@dockflow/client/db/schema';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { legacyNodeId } from './legacy-node-id';
import type { NodeBackfillKind } from './nodes-backfill';
import type { Db } from './nodes-writer';

/**
 * Which of `sourceIds` are currently trashed for this owner + kind.
 * Kind lists subtract these so a trashed document disappears from its
 * panel while its source row survives for restore/purge.
 */
export async function trashedNodeSourceIds(
  db: Db,
  input: { ownerId: string; kind: NodeBackfillKind; sourceIds: readonly number[] },
): Promise<Set<number>> {
  if (input.sourceIds.length === 0) return new Set();
  const byNodeId = new Map(
    input.sourceIds.map((sourceId) => [
      legacyNodeId(input.ownerId, input.kind, sourceId),
      sourceId,
    ]),
  );
  const rows = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(
      and(
        eq(nodes.ownerId, input.ownerId),
        inArray(nodes.id, [...byNodeId.keys()]),
        isNotNull(nodes.deletedAt),
      ),
    );
  return new Set(rows.flatMap((row) => byNodeId.get(row.id) ?? []));
}
