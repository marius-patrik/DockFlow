import { and, asc, desc, eq, gt, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { nodes } from './db/schema';
import { nodePermissionCache } from './node-permissions';
import { lockNodeSiblingScope } from './node-sibling-name';
import { purgeNodeIds } from './node-trash-purge-node-ids';
import type { NodeBackfillKind } from './nodes-backfill';
import type { requireDb } from './procedure';

/**
 * Node soft delete (database.md §11): `nodes.deleted_at` is the trash
 * bin for every file-like kind registered in `nodes`. Trash and
 * restore are owner-scoped state transitions, never hard deletes:
 * trash only moves a live row, restore only moves a trashed row, and
 * both bump the optimistic-concurrency `version`. Restore refuses
 * with a named conflict when a live sibling already reused the name
 * (case-insensitive, same owner + parent) instead of silently
 * creating two live rows with one name; the partial unique index
 * (§1/§11, migration 0051) plus the per-owner sibling lock make
 * that check race-proof.
 *
 * Hard delete is the purge below (retention job, or the owner's
 * explicit delete-forever): one transaction removes the whole
 * subtree identity rows, the kind source rows those identities
 * stand for (matched by the deterministic `legacyNodeId`, so a
 * purged document cannot be resurrected by the nodes backfill),
 * plus everything keyed by node id — search chunks, file versions,
 * media derivatives, doc versions and doc updates — so no
 * projection or history row outlives its node.
 * Doc/file history is append-only by trigger; the purge sets the
 * transaction-local `app.append_only_purge` GUC the trigger honours
 * for exactly this audited path. Blob bytes are reference-counted:
 * deleting the referencing rows makes their blobs zero-reference,
 * and the maintenance blob GC collects them after its grace period
 * (it counts `doc_versions` among the referencing tables).
 */

export type Db = ReturnType<typeof requireDb>;

export const NODE_TRASH_DEFAULT_RETENTION_DAYS = 30;
export const NODE_TRASH_PURGE_MAX_BATCH = 1000;
export const NODE_TRASH_LIST_MAX = 500;

/** Retention days from the environment, fail-closed to the default. */
export function nodeTrashRetentionDays(
  raw: string | undefined = process.env.DOCKFLOW_NODE_TRASH_RETENTION_DAYS,
): number {
  if (raw === undefined) return NODE_TRASH_DEFAULT_RETENTION_DAYS;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : NODE_TRASH_DEFAULT_RETENTION_DAYS;
}

function requireOwnerNode(ownerId: string, nodeId: string): void {
  if (!ownerId.trim()) throw new Error('node-trash: ownerId must not be empty');
  if (!nodeId.trim()) throw new Error('node-trash: nodeId must not be empty');
}

function requireOwner(ownerId: string): void {
  if (!ownerId.trim()) throw new Error('node-trash: ownerId must not be empty');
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
  const result = await db.transaction(async (tx) => {
    // Same lock order as the sibling-name writers: the conflict
    // check and the un-trash are atomic against allocations.
    await lockNodeSiblingScope(tx, input.ownerId);
    const [trashed] = await tx
      .select({ id: nodes.id, parentId: nodes.parentId, name: nodes.name })
      .from(nodes)
      .where(
        and(
          eq(nodes.id, input.nodeId),
          eq(nodes.ownerId, input.ownerId),
          isNotNull(nodes.deletedAt),
        ),
      )
      .limit(1);
    if (!trashed) return { restored: false, reason: 'not-trashed' } as const;
    const parentMatch =
      trashed.parentId === null ? isNull(nodes.parentId) : eq(nodes.parentId, trashed.parentId);
    const [conflict] = await tx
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
    if (conflict) {
      return { restored: false, reason: 'name-conflict', conflictId: conflict.id } as const;
    }
    const now = input.now ?? new Date();
    const restored = await tx
      .update(nodes)
      .set({ deletedAt: null, updatedAt: now, version: sql`${nodes.version} + 1` })
      .where(
        and(
          eq(nodes.id, input.nodeId),
          eq(nodes.ownerId, input.ownerId),
          isNotNull(nodes.deletedAt),
        ),
      )
      .returning({ id: nodes.id, workspaceId: nodes.workspaceId });
    return restored.length > 0
      ? ({ restored: true, workspaceId: restored[0]?.workspaceId ?? null } as const)
      : ({ restored: false, reason: 'not-trashed' } as const);
  });
  if (result.restored) {
    if (result.workspaceId) nodePermissionCache.invalidateWorkspace(result.workspaceId);
    return { restored: true };
  }
  return result;
}

export interface TrashedNode {
  id: string;
  kind: string;
  name: string;
  parentId: string | null;
  version: number;
  deletedAt: Date;
  updatedAt: Date;
}

/** The owner's trash, most recently trashed first, bounded. */
export async function listTrashedNodes(
  db: Db,
  input: {
    ownerId: string;
    limit?: number;
    /** Keyset cursor tuple (deleted_at desc, id asc), database.md §22. */
    cursor?: { deletedAt: Date; id: string } | null;
  },
): Promise<TrashedNode[]> {
  requireOwner(input.ownerId);
  const limit = Math.min(
    NODE_TRASH_LIST_MAX,
    Math.max(1, Math.trunc(input.limit ?? NODE_TRASH_LIST_MAX)),
  );
  const rows = await db
    .select({
      id: nodes.id,
      kind: nodes.kind,
      name: nodes.name,
      parentId: nodes.parentId,
      version: nodes.version,
      deletedAt: nodes.deletedAt,
      updatedAt: nodes.updatedAt,
    })
    .from(nodes)
    .where(
      and(
        eq(nodes.ownerId, input.ownerId),
        isNotNull(nodes.deletedAt),
        input.cursor
          ? or(
              lt(nodes.deletedAt, input.cursor.deletedAt),
              and(eq(nodes.deletedAt, input.cursor.deletedAt), gt(nodes.id, input.cursor.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(nodes.deletedAt), asc(nodes.id))
    .limit(limit);
  return rows.flatMap((row) =>
    row.deletedAt === null ? [] : [{ ...row, deletedAt: row.deletedAt }],
  );
}

export interface NodePurgeCascade {
  nodes: number;
  /** Kind source rows (document/diagram/slide/…) deleted with the node. */
  sourceRows: number;
  searchChunks: number;
  fileVersions: number;
  mediaDerivatives: number;
  docVersions: number;
  docUpdates: number;
}

export const EMPTY_CASCADE: NodePurgeCascade = {
  nodes: 0,
  sourceRows: 0,
  searchChunks: 0,
  fileVersions: 0,
  mediaDerivatives: 0,
  docVersions: 0,
  docUpdates: 0,
};

export { SOURCE_TABLES } from './node-trash-purge-kind-source-rows';

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface SourceGroup {
  ownerId: string;
  kind: NodeBackfillKind;
  nodeIds: Set<string>;
}

/**
 * Delete-forever for one trashed node the owner holds. Live,
 * missing or foreign nodes purge nothing — trash first, always.
 */
export async function purgeTrashedNode(
  db: Db,
  input: { ownerId: string; nodeId: string },
): Promise<NodePurgeCascade> {
  requireOwnerNode(input.ownerId, input.nodeId);
  const [trashed] = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)),
    )
    .limit(1);
  if (!trashed) return { ...EMPTY_CASCADE };
  return purgeNodeIds(db, [trashed.id]);
}

/** Empty the owner's trash: every trashed root, bounded per call. */
export async function purgeAllTrashedNodes(
  db: Db,
  input: { ownerId: string; limit?: number },
): Promise<NodePurgeCascade> {
  requireOwner(input.ownerId);
  const limit = Math.min(
    NODE_TRASH_PURGE_MAX_BATCH,
    Math.max(1, Math.trunc(input.limit ?? NODE_TRASH_PURGE_MAX_BATCH)),
  );
  const trashed = await db
    .select({ id: nodes.id })
    .from(nodes)
    .where(and(eq(nodes.ownerId, input.ownerId), isNotNull(nodes.deletedAt)))
    .orderBy(asc(nodes.deletedAt), asc(nodes.id))
    .limit(limit);
  return purgeNodeIds(
    db,
    trashed.map((row) => row.id),
  );
}

/**
 * Retention purge: hard-delete at most `limit` nodes trashed before
 * the cutoff, oldest first, with the full cascade. Bounded so one
 * maintenance tick never turns into an unbounded delete; the next
 * tick continues. `purged` counts every node removed, descendants
 * included.
 */
export async function purgeExpiredTrashedNodes(
  db: Db,
  input: { now?: Date; retentionDays?: number; limit?: number; ownerId?: string } = {},
): Promise<{ purged: number; cutoff: Date; cascade: NodePurgeCascade }> {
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
    .where(
      and(
        input.ownerId ? eq(nodes.ownerId, input.ownerId) : undefined,
        isNotNull(nodes.deletedAt),
        lt(nodes.deletedAt, cutoff),
      ),
    )
    .orderBy(asc(nodes.deletedAt), asc(nodes.id))
    .limit(limit);
  if (expired.length === 0) return { purged: 0, cutoff, cascade: { ...EMPTY_CASCADE } };
  const cascade = await purgeNodeIds(
    db,
    expired.map((row) => row.id),
  );
  return { purged: cascade.nodes, cutoff, cascade };
}
