import { sql } from 'drizzle-orm';
import { nodeTreeRowFromDb } from './node-tree-row-from-db';
import type { Db, NodeTreeRow } from './nodes-tree';
import { requireNodeId } from './nodes-tree-require-node-id';
import { requireOwnerId } from './nodes-tree-require-owner-id';

/**
 * Subtree rooted at `rootId` (root first, depth 0), ordered by
 * depth then case-insensitive name. Empty when the root is
 * missing or foreign. The `CYCLE` clause terminates the walk
 * even if a cycle somehow exists in stored rows.
 */
export async function listNodeSubtree(
  db: Db,
  input: { ownerId: string; rootId: string },
): Promise<NodeTreeRow[]> {
  const ownerId = requireOwnerId(input.ownerId);
  const rootId = requireNodeId('rootId', input.rootId);
  const result = await db.execute(sql`
    with recursive subtree as (
      select id, parent_id, kind, name, version, deleted_at, 0 as depth
      from nodes
      where id = ${rootId} and owner_id = ${ownerId}
      union all
      select n.id, n.parent_id, n.kind, n.name, n.version, n.deleted_at, s.depth + 1
      from nodes n
      join subtree s on n.parent_id = s.id
      where n.owner_id = ${ownerId}
    ) cycle id set is_cycle using path
    select id, parent_id, kind, name, version, deleted_at, depth
    from subtree
    where not is_cycle
    order by depth, lower(name), id
  `);
  return (result.rows as Array<Record<string, unknown>>).map(nodeTreeRowFromDb);
}
