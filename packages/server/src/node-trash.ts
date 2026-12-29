import { nodes } from '@dockflow/client/db/schema';
import { and, asc, eq, inArray, isNotNull, isNull, lt, ne, sql } from 'drizzle-orm';
import { nodePermissionCache } from './node-permissions';
import type { requireDb } from './procedure';

/**
 * Node soft delete (database.md §11, PLAN row 18): `nodes.deleted_at`
 * is the trash bin for every file-like kind registered in `nodes`.
 * Trash and restore are owner-scoped state transitions, never hard
 * deletes: trash only moves a live row, restore only moves a trashed
 * row, and both bump the optimistic-concurrency `version`. Restore
 * refuses with a named conflict when a live sibling already reused
 * the name (case-insensitive, same owner + parent) instead of
 * silently creating two live rows with one name; the partial unique
 * index that makes that check race-proof is the remaining §11 box.
 * Hard delete is only the bounded retention purge below, run by
 * db-maintenance; blob/search/doc-update cascade arrives with those
 * projections, so purge today removes the identity row (children
 * cascade through the `parent_id` self-FK).
 */

type Db = ReturnType<typeof requireDb>;

export const NODE_TRASH_DEFAULT_RETENTION_DAYS = 30;
export const NODE_TRASH_PURGE_MAX_BATCH = 1000;

function requireOwnerNode(ownerId: string, nodeId: string): void {
  if (!ownerId.trim()) throw new Error('node-trash: ownerId must not be empty');
  if (!nodeId.trim()) throw new Error('node-trash: nodeId must not be empty');
}

/** Retention cutoff: rows trashed strictly before this are purgeable. */
export function nodeTrashCutoff(now: Date, retentionDays: number): Date {
  if (!Number.isSafeInteger(retentionDays) || retentionDays <= 0) {
    throw new Error('node-trash: retentionDays must be a positive integer');
  }
  return new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
}

/** Move a live node to trash. False when missing, foreign or already trashed. */
export async function trashNode(
  db: Db,
  input: { ownerId: string; nodeId: string; now?: Date },
): Promise<boolean> {
  requireOwnerNode(input.ownerId, input.nodeId);
  const now = input.now ?? new Date();
  const trashed = await db
    .update(nodes)
    .set({ deletedAt: now, updatedAt: now, version: sql`${nodes.version} + 1` })
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNull(nodes.deletedAt)),
    )
    .returning({ id: nodes.id, workspaceId: nodes.workspaceId });
  // A cached pre-trash role must not keep granting reads.
  if (trashed[0]?.workspaceId) nodePermissionCache.invalidateWorkspace(trashed[0].workspaceId);
  return trashed.length > 0;
}

export type RestoreNodeResult =
  | { restored: true }
  | { restored: false; reason: 'not-trashed' }
  | { restored: false; reason: 'name-conflict'; conflictId: string };

/**
 * Restore a trashed node. A live sibling with the same
 * case-insensitive name under the same parent is a named conflict
 * the caller surfaces; the trashed row stays trashed.
 */
export async function restoreNode(
  db: Db,
  input: { ownerId: string; nodeId: string; now?: Date },
): Promise<RestoreNodeResult> {
  requireOwnerNode(input.ownerId, input.nodeId);
  const [trashed] = await db
    .select({ id: nodes.id, parentId: nodes.parentId, name: nodes.name })
    .from(nodes)
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)),
    )
    .limit(1);
  if (!trashed) return { restored: false, reason: 'not-trashed' };
  const parentMatch =
    trashed.parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, trashed.parentId);
  const [conflict] = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(
      and(
        eq(nodes.ownerId, input.ownerId),
        parentMatch,
        ne(nodes.id, input.nodeId),
        isNull(nodes.deletedAt),
        sql`lower(${nodes.name}) = lower(${trashed.name})`,
      ),
    )
    .limit(1);
  if (conflict) return { restored: false, reason: 'name-conflict', conflictId: conflict.id };
  const now = input.now ?? new Date();
  const restored = await db
    .update(nodes)
    .set({ deletedAt: null, updatedAt: now, version: sql`${nodes.version} + 1` })
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)),
    )
    .returning({ id: nodes.id, workspaceId: nodes.workspaceId });
  if (restored[0]?.workspaceId) nodePermissionCache.invalidateWorkspace(restored[0].workspaceId);
  return restored.length > 0 ? { restored: true } : { restored: false, reason: 'not-trashed' };
}

/**
 * Retention purge: hard-delete at most `limit` nodes trashed before
 * the cutoff, oldest first. Bounded so one maintenance tick never
 * turns into an unbounded delete; the next tick continues.
 */
export async function purgeExpiredTrashedNodes(
  db: Db,
  input: { now?: Date; retentionDays?: number; limit?: number } = {},
): Promise<{ purged: number; cutoff: Date }> {
  const cutoff = nodeTrashCutoff(
    input.now ?? new Date(),
    input.retentionDays ?? NODE_TRASH_DEFAULT_RETENTION_DAYS,
  );
  const limit = Math.min(
    NODE_TRASH_PURGE_MAX_BATCH,
    Math.max(1, Math.trunc(input.limit ?? NODE_TRASH_PURGE_MAX_BATCH)),
  );
  const expired = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(and(isNotNull(nodes.deletedAt), lt(nodes.deletedAt, cutoff)))
    .orderBy(asc(nodes.deletedAt), asc(nodes.id))
    .limit(limit);
  if (expired.length === 0) return { purged: 0, cutoff };
  const deleted = await db
    .delete(nodes)
    .where(
      inArray(
        nodes.id,
        expired.map((row) => row.id),
      ),
    )
    .returning({ id: nodes.id });
  return { purged: deleted.length, cutoff };
}
