import {
  blenderScenes,
  cadDesigns,
  diagrams,
  docUpdates,
  documentStates,
  docVersions,
  fileVersions,
  illustratorDocuments,
  mediaDerivatives,
  nodes,
  presentations,
  searchChunks,
  sheetWorkbooks,
} from '@dockflow/client/db/schema';
import { CAD_RECOVERY_PREFIX } from '@dockflow/client/lib/cad/documents';
import { CAD_VERSION_PREFIX } from '@dockflow/client/lib/cad/versioning';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { CAD_RECOVERY_PREFIX } from '@dockflow/plugin-cad/functions/documents';
import { CAD_VERSION_PREFIX } from '@dockflow/plugin-cad/functions/versioning';
import { and, asc, desc, eq, inArray, isNotNull, isNull, like, lt, ne, sql } from 'drizzle-orm';
import { nodePermissionCache } from './node-permissions';
import { lockNodeSiblingScope } from './node-sibling-name';
import { legacyNodeId, type NodeBackfillKind } from './nodes-backfill';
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

type Db = ReturnType<typeof requireDb>;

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

const EMPTY_CASCADE: NodePurgeCascade = {
  nodes: 0,
  sourceRows: 0,
  searchChunks: 0,
  fileVersions: 0,
  mediaDerivatives: 0,
  docVersions: 0,
  docUpdates: 0,
};

/**
 * Expand purge roots to their full subtrees. Children cascade with a
 * purged parent even when the child itself was never trashed — the
 * parent_id self-FK would delete them anyway; collecting them first
 * is what lets their keyed rows cascade too instead of orphaning.
 */
async function collectSubtreeIds(db: Db, rootIds: readonly string[]): Promise<string[]> {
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

/**
 * Hard-delete the given node roots, their subtrees, and every row
 * keyed by those node ids, in one transaction. Blob rows stay: the
 * referencing rows deleted here drop their refcount to zero and the
 * maintenance blob GC collects the bytes after its grace period.
 */
/** Kind source tables: every one is owner-keyed by `user_id` + serial `id`. */
const SOURCE_TABLES = {
  document: documentStates,
  diagram: diagrams,
  slide: presentations,
  sheet: sheetWorkbooks,
  vector: illustratorDocuments,
  cad: cadDesigns,
  blender: blenderScenes,
} as const;

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

interface SourceGroup {
  ownerId: string;
  kind: NodeBackfillKind;
  nodeIds: Set<string>;
}

/**
 * Hard-delete the source rows behind one owner+kind group of purged
 * identities, matched by recomputing each row's deterministic
 * `legacyNodeId`. CAD recovery/version snapshot rows keyed by the
 * design id go with it, as in the CAD panel's own purge.
 */
async function purgeKindSourceRows(tx: Tx, group: SourceGroup): Promise<number> {
  const table = SOURCE_TABLES[group.kind];
  const rows = await tx.select({ id: table.id }).from(table).where(eq(table.userId, group.ownerId));
  const hit = rows
    .filter((row) => group.nodeIds.has(legacyNodeId(group.ownerId, group.kind, row.id)))
    .map((row) => row.id);
  if (hit.length === 0) return 0;
  const deleted = await tx.delete(table).where(inArray(table.id, hit)).returning({ id: table.id });
  if (group.kind === 'cad') {
    for (const sourceId of hit) {
      await tx
        .delete(cadDesigns)
        .where(
          and(
            eq(cadDesigns.userId, group.ownerId),
            eq(cadDesigns.name, `${CAD_RECOVERY_PREFIX}${sourceId}`),
          ),
        );
      await tx
        .delete(cadDesigns)
        .where(
          and(
            eq(cadDesigns.userId, group.ownerId),
            like(cadDesigns.name, `${CAD_VERSION_PREFIX}${sourceId}:%`),
          ),
        );
    }
  }
  return deleted.length;
}

async function purgeNodeIds(db: Db, rootIds: readonly string[]): Promise<NodePurgeCascade> {
  if (rootIds.length === 0) return { ...EMPTY_CASCADE };
  const ids = await collectSubtreeIds(db, rootIds);
  // Identity rows being purged, grouped owner+kind for source purge.
  const identityRows = await db
    .select({ id: nodes.id, ownerId: nodes.ownerId, kind: nodes.kind })
    .from(nodes)
    .where(inArray(nodes.id, ids));
  const sourceGroups = new Map<string, SourceGroup>();
  for (const row of identityRows) {
    if (!(row.kind in SOURCE_TABLES)) continue;
    const kind = row.kind as NodeBackfillKind;
    const key = `${row.ownerId}\0${kind}`;
    const group = sourceGroups.get(key) ?? { ownerId: row.ownerId, kind, nodeIds: new Set() };
    group.nodeIds.add(row.id);
    sourceGroups.set(key, group);
  }
  return db.transaction(async (tx) => {
    let sourceRows = 0;
    for (const group of sourceGroups.values()) {
      sourceRows += await purgeKindSourceRows(tx, group);
    }
    // Audited-purge exception to the append-only history trigger.
    await tx.execute(sql`select set_config('app.append_only_purge', 'on', true)`);
    const chunks = await tx
      .delete(searchChunks)
      .where(inArray(searchChunks.entityId, ids))
      .returning({ id: searchChunks.id });
    const files = await tx
      .delete(fileVersions)
      .where(inArray(fileVersions.nodeId, ids))
      .returning({ id: fileVersions.id });
    const derivatives = await tx
      .delete(mediaDerivatives)
      .where(inArray(mediaDerivatives.nodeId, ids))
      .returning({ id: mediaDerivatives.id });
    const versions = await tx
      .delete(docVersions)
      .where(inArray(docVersions.nodeId, ids))
      .returning({ id: docVersions.id });
    const updates = await tx
      .delete(docUpdates)
      .where(inArray(docUpdates.nodeId, ids))
      .returning({ id: docUpdates.id });
    const deleted = await tx
      .delete(nodes)
      .where(inArray(nodes.id, ids))
      .returning({ id: nodes.id });
    return {
      nodes: deleted.length,
      sourceRows,
      searchChunks: chunks.length,
      fileVersions: files.length,
      mediaDerivatives: derivatives.length,
      docVersions: versions.length,
      docUpdates: updates.length,
    };
  });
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
