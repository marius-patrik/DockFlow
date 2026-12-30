import { cadDesigns } from '@dockflow/client/db/schema';
import { CAD_RECOVERY_PREFIX } from '@dockflow/client/lib/cad/documents';
import { CAD_VERSION_PREFIX } from '@dockflow/client/lib/cad/versioning';
import { and, eq, inArray, like } from 'drizzle-orm';
import { legacyNodeId } from './legacy-node-id';
import { SOURCE_TABLES, type SourceGroup, type Tx } from './node-trash';

/**
 * Hard-delete the source rows behind one owner+kind group of purged
 * identities, matched by recomputing each row's deterministic
 * `legacyNodeId`. CAD recovery/version snapshot rows keyed by the
 * design id go with it, as in the CAD panel's own purge.
 */
export async function purgeKindSourceRows(tx: Tx, group: SourceGroup): Promise<number> {
  const table = SOURCE_TABLES[group.kind];
  const rows = await tx.select({ id: table.id }).from(table).where(eq(table.userId, group.ownerId));
  const hit = rows
    .filter((row) => group.nodeIds.has(legacyNodeId(group.ownerId, group.kind, row.id)))
    .map((row) => row.id);
  if (hit.length === 0) return 0;
  const deleted = await tx.delete(table).where(inArray(table.id, hit)).returning({ id: table.id });
  if (group.kind === 'cad') {
    for (const sourceId of hit) {
      await tx
        .delete(cadDesigns)
        .where(
          and(
            eq(cadDesigns.userId, group.ownerId),
            eq(cadDesigns.name, `${CAD_RECOVERY_PREFIX}${sourceId}`),
          ),
        );
      await tx
        .delete(cadDesigns)
        .where(
          and(
            eq(cadDesigns.userId, group.ownerId),
            like(cadDesigns.name, `${CAD_VERSION_PREFIX}${sourceId}:%`),
          ),
        );
    }
  }
  return deleted.length;
}
