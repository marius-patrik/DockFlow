import { nodes } from '@dockflow/client/db/schema';
import { inArray } from 'drizzle-orm';
import type { Db } from './node-trash';

/**
 * Expand purge roots to their full subtrees. Children cascade with a
 * purged parent even when the child itself was never trashed — the
 * parent_id self-FK would delete them anyway; collecting them first
 * is what lets their keyed rows cascade too instead of orphaning.
 */
export async function collectSubtreeIds(db: Db, rootIds: readonly string[]): Promise<string[]> {
  const collected = new Set(rootIds);
  let frontier = [...rootIds];
  while (frontier.length > 0) {
    const children = await db
      .select({ id: nodes.id })
      .from(nodes)
      .where(inArray(nodes.parentId, frontier));
    frontier = children.map((row) => row.id).filter((id) => !collected.has(id));
    for (const id of frontier) collected.add(id);
  }
  return [...collected];
}
