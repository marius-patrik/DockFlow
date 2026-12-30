import { nodes } from '@dockflow/client/db/schema';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import {
  allocateNodeSiblingName,
  liveSiblingNamesLower,
  lockNodeSiblingScope,
} from './node-sibling-name';
import { legacyNodeId, type NodeBackfillKind } from './nodes-backfill';
import type { requireDb } from './require-db';

/**
 * Nodes writer switch-over (DB slice 6, issue #298): document writers
 * maintain their `nodes` identity row in the same request that creates,
 * renames or deletes the document, instead of waiting for the periodic
 * backfill (`nodes-backfill.ts`, which stays as the reconciler for
 * rows written by paths that predate the switch — imports, restores,
 * recovery/version rows).
 *
 * Identity is the deterministic `legacyNodeId(owner, kind, sourceId)`,
 * so writer and backfill converge on the same row and both are
 * idempotent. Sync is an upsert: create inserts version 1, a later
 * sync (rename/save) updates name + `updated_at` and bumps `version`
 * — the optimistic-concurrency counter for the node. Sync never
 * clears a trash stamp: a trashed document stays trashed until the
 * owner restores it from the Trash dialog (`node-trash.ts`), so a
 * save or open of a trashed row cannot silently resurrect it.
 * Kind-panel delete trashes the identity row (`trashNodeIdentity`)
 * and keeps the source row; hard delete is the node purge, which
 * removes the source row with the identity (`node-trash.ts`).
 * `removeNodeIdentity` remains for explicit purge paths that delete
 * the source row themselves (CAD purge).
 */

type Db = ReturnType<typeof requireDb>;

export interface NodeIdentityInput {
  ownerId: string;
  kind: NodeBackfillKind;
  sourceId: number;
  name: string;
  workspaceId?: string;
}

/** Pure planning: writer input → the exact node row the upsert writes. */
export function planNodeIdentity(input: NodeIdentityInput): typeof nodes.$inferInsert {
  return {
    id: legacyNodeId(input.ownerId, input.kind, input.sourceId),
    ownerId: input.ownerId,
    parentId: null,
    kind: input.kind,
    name: input.name,
    // Omit when unknown: DEFAULT NULL + stamp trigger resolve the
    // owner's personal workspace (workspace_id is NOT NULL, row 21).
    ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
    version: 1,
    deletedAt: null,
  };
}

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

/** Remove the identity row for a deleted document. */
export async function removeNodeIdentity(
  db: Db,
  input: Omit<NodeIdentityInput, 'name'>,
): Promise<boolean> {
  const id = legacyNodeId(input.ownerId, input.kind, input.sourceId);
  const deleted = await db
    .delete(nodes)
    .where(and(eq(nodes.id, id), eq(nodes.ownerId, input.ownerId)))
    .returning({ id: nodes.id });
  return deleted.length > 0;
}

/**
 * Trash the identity row for a kind-panel delete (database.md §11):
 * the source row stays, `deleted_at` stamps the node, and kind lists
 * filter it out via `trashedNodeSourceIds`. Upsert, so a document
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

/**
 * Which of `sourceIds` are currently trashed for this owner + kind.
 * Kind lists subtract these so a trashed document disappears from its
 * panel while its source row survives for restore/purge.
 */
export async function trashedNodeSourceIds(
  db: Db,
  input: { ownerId: string; kind: NodeBackfillKind; sourceIds: readonly number[] },
): Promise<Set<number>> {
  if (input.sourceIds.length === 0) return new Set();
  const byNodeId = new Map(
    input.sourceIds.map((sourceId) => [
      legacyNodeId(input.ownerId, input.kind, sourceId),
      sourceId,
    ]),
  );
  const rows = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(
      and(
        eq(nodes.ownerId, input.ownerId),
        inArray(nodes.id, [...byNodeId.keys()]),
        isNotNull(nodes.deletedAt),
      ),
    );
  return new Set(rows.flatMap((row) => byNodeId.get(row.id) ?? []));
}
