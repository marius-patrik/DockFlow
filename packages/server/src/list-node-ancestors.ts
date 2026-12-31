import { sql } from 'drizzle-orm';
import { nodeTreeRowFromDb } from './node-tree-row-from-db';
import type { Db, NodeTreeRow } from './nodes-tree';
import { requireNodeId } from './nodes-tree-require-node-id';
import { requireOwnerId } from './nodes-tree-require-owner-id';

/**
 * Ancestor chain starting at `nodeId` itself (depth 0) up to the
 * root, owner-scoped, `CYCLE`-bounded. This is the walk the move
 * guard checks: reparenting under any node whose chain contains
 * the moved node would close a cycle.
 */
export async function listNodeAncestors(
  db: Db,
  input: { ownerId: string; nodeId: string },
): Promise<NodeTreeRow[]> {
  const ownerId = requireOwnerId(input.ownerId);
  const nodeId = requireNodeId('nodeId', input.nodeId);
  const result = await db.execute(sql`
    with recursive ancestors as (
      select id, parent_id, kind, name, version, deleted_at, 0 as depth
      from nodes
      where id = ${nodeId} and owner_id = ${ownerId}
      union all
      select n.id, n.parent_id, n.kind, n.name, n.version, n.deleted_at, a.depth + 1
      from nodes n
      join ancestors a on n.id = a.parent_id
      where n.owner_id = ${ownerId}
    ) cycle id set is_cycle using path
    select id, parent_id, kind, name, version, deleted_at, depth
    from ancestors
    where not is_cycle
    order by depth
  `);
  return (result.rows as Array<Record<string, unknown>>).map(nodeTreeRowFromDb);
}
