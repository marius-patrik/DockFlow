import type { nodes } from '@dockflow/client/db/schema';
import { legacyNodeId } from './legacy-node-id';
import type { NodeBackfillSource } from './nodes-backfill';

/** Pure planning: source rows → node inserts (deduped by node id). */
export function planNodeBackfill(sources: readonly NodeBackfillSource[]) {
  const planned = new Map<string, typeof nodes.$inferInsert>();
  for (const source of sources) {
    for (const row of source.rows) {
      const id = legacyNodeId(row.ownerId, source.kind, row.id);
      if (planned.has(id)) continue;
      planned.set(id, {
        id,
        ownerId: row.ownerId,
        parentId: null,
        kind: source.kind,
        name: row.name,
        version: 1,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      });
    }
  }
  return [...planned.values()];
}
