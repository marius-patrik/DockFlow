import { nodes } from '@dockflow/client/db/schema';
import { eq, sql } from 'drizzle-orm';
import type { Db, NodeIdentityInput } from './nodes-writer';
import { planNodeIdentity } from './plan-node-identity';

/**
 * Create-or-update the identity row for a document the writer just
 * saved. Returns the node id so callers can surface it.
 */
export async function syncNodeIdentity(db: Db, input: NodeIdentityInput): Promise<string> {
  const planned = planNodeIdentity(input);
  const now = new Date();
  await db
    .insert(nodes)
    .values({ ...planned, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: nodes.id,
      set: {
        name: planned.name,
        workspaceId: planned.workspaceId,
        updatedAt: now,
        version: sql`${nodes.version} + 1`,
      },
      // Identity rows are owner-scoped: a deterministic id collision
      // with another owner's row must never rewrite theirs.
      setWhere: eq(nodes.ownerId, input.ownerId),
    });
  return planned.id as string;
}
