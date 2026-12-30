import {
  docUpdates,
  docVersions,
  fileVersions,
  mediaDerivatives,
  nodes,
  searchChunks,
} from '@dockflow/client/db/schema';
import { inArray, sql } from 'drizzle-orm';
import {
  type Db,
  EMPTY_CASCADE,
  type NodePurgeCascade,
  SOURCE_TABLES,
  type SourceGroup,
} from './node-trash';
import { collectSubtreeIds } from './node-trash-collect-subtree-ids';
import { purgeKindSourceRows } from './node-trash-purge-kind-source-rows';
import type { NodeBackfillKind } from './nodes-backfill';

export async function purgeNodeIds(db: Db, rootIds: readonly string[]): Promise<NodePurgeCascade> {
  if (rootIds.length === 0) return { ...EMPTY_CASCADE };
  const ids = await collectSubtreeIds(db, rootIds);
  // Identity rows being purged, grouped owner+kind for source purge.
  const identityRows = await db
    .select({ id: nodes.id, ownerId: nodes.ownerId, kind: nodes.kind })
    .from(nodes)
    .where(inArray(nodes.id, ids));
  const sourceGroups = new Map<string, SourceGroup>();
  for (const row of identityRows) {
    if (!(row.kind in SOURCE_TABLES)) continue;
    const kind = row.kind as NodeBackfillKind;
    const key = `${row.ownerId}\0${kind}`;
    const group = sourceGroups.get(key) ?? { ownerId: row.ownerId, kind, nodeIds: new Set() };
    group.nodeIds.add(row.id);
    sourceGroups.set(key, group);
  }
  return db.transaction(async (tx) => {
    let sourceRows = 0;
    for (const group of sourceGroups.values()) {
      sourceRows += await purgeKindSourceRows(tx, group);
    }
    // Audited-purge exception to the append-only history trigger.
    await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
    const chunks = await tx
      .delete(searchChunks)
      .where(inArray(searchChunks.entityId, ids))
      .returning({ id: searchChunks.id });
    const files = await tx
      .delete(fileVersions)
      .where(inArray(fileVersions.nodeId, ids))
      .returning({ id: fileVersions.id });
    const derivatives = await tx
      .delete(mediaDerivatives)
      .where(inArray(mediaDerivatives.nodeId, ids))
      .returning({ id: mediaDerivatives.id });
    const versions = await tx
      .delete(docVersions)
      .where(inArray(docVersions.nodeId, ids))
      .returning({ id: docVersions.id });
    const updates = await tx
      .delete(docUpdates)
      .where(inArray(docUpdates.nodeId, ids))
      .returning({ id: docUpdates.id });
    const deleted = await tx
      .delete(nodes)
      .where(inArray(nodes.id, ids))
      .returning({ id: nodes.id });
    return {
      nodes: deleted.length,
      sourceRows,
      searchChunks: chunks.length,
      fileVersions: files.length,
      mediaDerivatives: derivatives.length,
      docVersions: versions.length,
      docUpdates: updates.length,
    };
  });
}
