import { and, eq, sql } from 'drizzle-orm';
import { nodes } from './db/schema';
import {
  allocateNodeSiblingName,
  liveSiblingNamesLower,
  lockNodeSiblingScope,
} from './node-sibling-name';
import type { Db, NodeIdentityInput } from './nodes-writer';
import { planNodeIdentity } from './plan-node-identity';

/**
 * Create-or-update the identity row for a document the writer just
 * saved. Returns the node id so callers can surface it.
 */
export async function syncNodeIdentity(db: Db, input: NodeIdentityInput): Promise<string> {
  const planned = planNodeIdentity(input);
  const now = new Date();
  return db.transaction(async (tx) => {
    // Unique live sibling names (§1): sources may share a name, node
    // rows may not. Allocate in the scope the row already lives in
    // (root for a new row, its folder after a move) under the
    // per-owner lock, excluding this row so re-syncs are stable.
    await lockNodeSiblingScope(tx, input.ownerId);
    const [existing] = await tx
      .select({ parentId: nodes.parentId })
      .from(nodes)
      .where(and(eq(nodes.id, planned.id as string), eq(nodes.ownerId, input.ownerId)))
      .limit(1);
    const taken = await liveSiblingNamesLower(tx, {
      ownerId: input.ownerId,
      parentId: existing?.parentId ?? null,
      excludeId: planned.id as string,
    });
    const name = allocateNodeSiblingName(taken, planned.name as string);
    await tx
      .insert(nodes)
      .values({ ...planned, name, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: nodes.id,
        set: {
          name,
          ...(planned.workspaceId ? { workspaceId: planned.workspaceId } : {}),
          updatedAt: now,
          version: sql`${nodes.version} + 1`,
        },
        // Identity rows are owner-scoped: a deterministic id collision
        // with another owner's row must never rewrite theirs.
        setWhere: eq(nodes.ownerId, input.ownerId),
      });
    return planned.id as string;
  });
}
