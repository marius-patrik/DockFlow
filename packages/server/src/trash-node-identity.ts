import { eq, sql } from 'drizzle-orm';
import { nodes } from './db/schema';
import type { Db, NodeIdentityInput } from './nodes-writer';
import { planNodeIdentity } from './plan-node-identity';

/**
 * Trash the identity row for a kind-panel delete (database.md §11):
 * the source row stays, `deleted_at` stamps the node, and kind lists
 * filter it out via the trashed-identity anti-join
 * (`creator-list-where.ts`). Upsert, so a document
 * whose identity row was never backfilled still lands in the bin
 * with its current name. Re-trashing keeps the first stamp.
 */
export async function trashNodeIdentity(
  db: Db,
  input: NodeIdentityInput,
  now: Date = new Date(),
): Promise<string> {
  const planned = planNodeIdentity(input);
  await db
    .insert(nodes)
    .values({ ...planned, deletedAt: now, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: nodes.id,
      set: {
        name: planned.name,
        deletedAt: sql`coalesce(${nodes.deletedAt}, ${now})`,
        updatedAt: now,
        version: sql`${nodes.version} + 1`,
      },
      setWhere: eq(nodes.ownerId, input.ownerId),
    });
  return planned.id as string;
}
