import { createHash } from 'node:crypto';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { syncCadProject } from './cad-project-metadata';
import { documents, sheets } from './db/node-subtypes-schema';
import {
  blenderScenes,
  cadDesigns,
  diagrams,
  documentStates,
  illustratorDocuments,
  nodes,
  presentations,
  sheetWorkbooks,
} from './db/schema';
import { allocateNodeSiblingName, lockNodeSiblingScope } from './node-sibling-name';
import { syncDocumentSubtype, syncSheetSubtype } from './node-subtypes';
import type { requireDb } from './procedure';

/**
 * Nodes backfill for existing document types (DB slice 6, issue #298).
 *
 * Every pre-nodes document row gets a `nodes` identity row with a
 * deterministic id derived from (owner, kind, source id), so the
 * backfill is idempotent — re-running it inserts nothing — and the
 * writer switch-over can compute the same id for a document it is
 * about to save instead of looking a mapping up. Existing node rows
 * are never overwritten: once a node exists its name/trash state is
 * the node's own, and the backfill only fills gaps.
 */

type Db = ReturnType<typeof requireDb>;

const NODE_BACKFILL_KINDS = [
  'document',
  'diagram',
  'slide',
  'sheet',
  'vector',
  'cad',
  'blender',
] as const;
export type NodeBackfillKind = (typeof NODE_BACKFILL_KINDS)[number];

/** Deterministic UUID (RFC 9562 v8 layout) for a legacy document row. */
export function legacyNodeId(ownerId: string, kind: NodeBackfillKind, sourceId: number): string {
  if (!ownerId.trim()) throw new Error('nodes-backfill: ownerId must not be empty');
  if (!Number.isSafeInteger(sourceId) || sourceId < 0) {
    throw new Error(`nodes-backfill: sourceId must be a non-negative integer, got ${sourceId}`);
  }
  const bytes = createHash('sha256')
    .update(`dockflow-node:${ownerId}:${kind}:${sourceId}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = 0x80 | ((bytes[6] ?? 0) & 0x0f); // version 8 (custom)
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f); // variant 10
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Deterministic node id for a file-keyed entity with no source row
 * id of its own (PDF annotations, row 13): same v8 layout as
 * `legacyNodeId`, keyed by the external file locator so every
 * annotation of one file shares one `pdf` node.
 */
export function fileNodeId(ownerId: string, kind: string, fileKey: string): string {
  if (!ownerId.trim() || !kind.trim() || !fileKey.trim()) {
    throw new Error('nodes-backfill: ownerId, kind and fileKey must not be empty');
  }
  const bytes = createHash('sha256')
    .update(`dockflow-node-file:${ownerId}:${kind}:${fileKey}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = 0x80 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

interface NodeBackfillSource {
  kind: NodeBackfillKind;
  rows: readonly { id: number; ownerId: string; name: string; createdAt: Date; updatedAt: Date }[];
}

/** Pure planning: source rows → node inserts (deduped by node id). */
export function planNodeBackfill(sources: readonly NodeBackfillSource[]) {
  const planned = new Map<string, typeof nodes.$inferInsert>();
  for (const source of sources) {
    for (const row of source.rows) {
      const id = legacyNodeId(row.ownerId, source.kind, row.id);
      if (planned.has(id)) continue;
      planned.set(id, {
        id,
        ownerId: row.ownerId,
        parentId: null,
        kind: source.kind,
        name: row.name,
        version: 1,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      });
    }
  }
  return [...planned.values()];
}

interface NodeBackfillResult {
  scanned: number;
  inserted: number;
  subtypesSynced: number;
  byKind: Record<string, { scanned: number; inserted: number }>;
}

const BATCH = 500;

/**
 * Backfill node identity rows for every existing document type.
 * Batched inserts with ON CONFLICT DO NOTHING; safe to run on every
 * maintenance tick and concurrently with itself.
 */
export async function backfillNodes(
  db: Db,
  options: { ownerId?: string } = {},
): Promise<NodeBackfillResult> {
  // Maintenance runs this per owner under that owner's RLS context
  // (database.md §15): tenant policies admit only the owner's rows,
  // so a cross-tenant scan would see nothing under a non-owner role.
  const ownerId = options.ownerId;
  const sources: NodeBackfillSource[] = [
    {
      kind: 'document',
      rows: (
        await db
          .select({
            id: documentStates.id,
            ownerId: documentStates.userId,
            name: documentStates.title,
            createdAt: documentStates.createdAt,
            updatedAt: documentStates.updatedAt,
          })
          .from(documentStates)
          .where(ownerId ? eq(documentStates.userId, ownerId) : undefined)
          .orderBy(asc(documentStates.id))
      ).map((row) => ({ ...row, name: row.name || 'Untitled document' })),
    },
    {
      kind: 'diagram',
      rows: await db
        .select({
          id: diagrams.id,
          ownerId: diagrams.userId,
          name: diagrams.name,
          createdAt: diagrams.createdAt,
          updatedAt: diagrams.updatedAt,
        })
        .from(diagrams)
        .where(ownerId ? eq(diagrams.userId, ownerId) : undefined)
        .orderBy(asc(diagrams.id)),
    },
    {
      kind: 'slide',
      rows: await db
        .select({
          id: presentations.id,
          ownerId: presentations.userId,
          name: presentations.name,
          createdAt: presentations.createdAt,
          updatedAt: presentations.updatedAt,
        })
        .from(presentations)
        .where(ownerId ? eq(presentations.userId, ownerId) : undefined)
        .orderBy(asc(presentations.id)),
    },
    {
      kind: 'sheet',
      rows: await db
        .select({
          id: sheetWorkbooks.id,
          ownerId: sheetWorkbooks.userId,
          name: sheetWorkbooks.name,
          createdAt: sheetWorkbooks.createdAt,
          updatedAt: sheetWorkbooks.updatedAt,
        })
        .from(sheetWorkbooks)
        .where(ownerId ? eq(sheetWorkbooks.userId, ownerId) : undefined)
        .orderBy(asc(sheetWorkbooks.id)),
    },
    {
      kind: 'vector',
      rows: await db
        .select({
          id: illustratorDocuments.id,
          ownerId: illustratorDocuments.userId,
          name: illustratorDocuments.name,
          createdAt: illustratorDocuments.createdAt,
          updatedAt: illustratorDocuments.updatedAt,
        })
        .from(illustratorDocuments)
        .where(ownerId ? eq(illustratorDocuments.userId, ownerId) : undefined)
        .orderBy(asc(illustratorDocuments.id)),
    },
    {
      kind: 'cad',
      rows: await db
        .select({
          id: cadDesigns.id,
          ownerId: cadDesigns.userId,
          name: cadDesigns.name,
          createdAt: cadDesigns.createdAt,
          updatedAt: cadDesigns.updatedAt,
        })
        .from(cadDesigns)
        .where(ownerId ? eq(cadDesigns.userId, ownerId) : undefined)
        .orderBy(asc(cadDesigns.id)),
    },
    {
      kind: 'blender',
      rows: await db
        .select({
          id: blenderScenes.id,
          ownerId: blenderScenes.userId,
          name: blenderScenes.name,
          createdAt: blenderScenes.createdAt,
          updatedAt: blenderScenes.updatedAt,
        })
        .from(blenderScenes)
        .where(ownerId ? eq(blenderScenes.userId, ownerId) : undefined)
        .orderBy(asc(blenderScenes.id)),
    },
  ];

  const result: NodeBackfillResult = { scanned: 0, inserted: 0, subtypesSynced: 0, byKind: {} };
  const plannedByKind = sources.map((source) => planNodeBackfill([source]));
  // Unique live sibling names (§1): planned rows land at the root, so
  // allocate each name against the owner's live root siblings (and
  // the rows allocated earlier in this run) under the per-owner
  // locks, taken in sorted owner order so concurrent backfills and
  // writer syncs serialise instead of colliding on the index.
  // Rows that already exist keep their name and consume no suffix.
  await db.transaction(async (tx) => {
    const owners = [
      ...new Set(plannedByKind.flatMap((planned) => planned.map((row) => row.ownerId))),
    ].sort();
    for (const ownerId of owners) await lockNodeSiblingScope(tx, ownerId);
    const existingIds = new Set<string>();
    const takenByOwner = new Map<string, Set<string>>();
    if (owners.length > 0) {
      const liveRoot = await tx
        .select({ id: nodes.id, ownerId: nodes.ownerId, name: nodes.name })
        .from(nodes)
        .where(
          and(inArray(nodes.ownerId, owners), isNull(nodes.parentId), isNull(nodes.deletedAt)),
        );
      for (const row of liveRoot) {
        existingIds.add(row.id);
        const taken = takenByOwner.get(row.ownerId) ?? new Set<string>();
        taken.add(row.name.toLowerCase());
        takenByOwner.set(row.ownerId, taken);
      }
      // A planned row may already exist trashed or inside a folder;
      // it inserts nothing, so it must not consume a root suffix.
      const plannedIds = plannedByKind.flatMap((planned) => planned.map((row) => row.id as string));
      for (let offset = 0; offset < plannedIds.length; offset += BATCH) {
        const found = await tx
          .select({ id: nodes.id })
          .from(nodes)
          .where(inArray(nodes.id, plannedIds.slice(offset, offset + BATCH)));
        for (const row of found) existingIds.add(row.id);
      }
    }
    for (const [index, source] of sources.entries()) {
      const planned = (plannedByKind[index] ?? []).map((row) => {
        if (existingIds.has(row.id as string)) return row;
        const taken = takenByOwner.get(row.ownerId) ?? new Set<string>();
        const name = allocateNodeSiblingName(taken, row.name as string);
        taken.add(name.toLowerCase());
        takenByOwner.set(row.ownerId, taken);
        return { ...row, name };
      });
      let inserted = 0;
      for (let offset = 0; offset < planned.length; offset += BATCH) {
        const batch = planned.slice(offset, offset + BATCH);
        const rows = await tx
          .insert(nodes)
          .values(batch)
          .onConflictDoNothing({ target: nodes.id })
          .returning({ id: nodes.id });
        inserted += rows.length;
      }
      result.byKind[source.kind] = { scanned: source.rows.length, inserted };
      result.scanned += source.rows.length;
      result.inserted += inserted;
    }
  });
  // CAD subtype convergence (PLAN row 17): designs that predate the
  // cad_projects table (or arrived via import/restore) gain their
  // subtype row here, extracted from the stored document. Hidden
  // recovery/version/collab rows are not designs and stay out.
  const cadRows = await db
    .select({
      id: cadDesigns.id,
      ownerId: cadDesigns.userId,
      name: cadDesigns.name,
      document: cadDesigns.document,
    })
    .from(cadDesigns)
    .where(ownerId ? eq(cadDesigns.userId, ownerId) : undefined)
    .orderBy(asc(cadDesigns.id));
  for (const row of cadRows) {
    if (
      row.name.startsWith('__recovery__:') ||
      row.name.startsWith('__version__:') ||
      row.name.startsWith('__collab__:')
    ) {
      continue;
    }
    await syncCadProject(db, {
      ownerId: row.ownerId,
      cadDesignId: row.id,
      document: row.document,
    });
  }
  result.subtypesSynced = await reconcileNodeSubtypes(db, ownerId);
  return result;
}

/**
 * Subtype reconciler (rows 12–13): document/sheet rows written
 * before the subtypes existed (or by a path that skipped the save
 * transaction) gain their `node_id` link + subtype projection.
 * Only missing/stale projections sync — a subtype at least as new
 * as its source row is left alone, so maintenance ticks stay cheap.
 */
async function reconcileNodeSubtypes(db: Db, ownerId?: string): Promise<number> {
  let synced = 0;
  const documentRows = await db
    .select()
    .from(documentStates)
    .where(ownerId ? eq(documentStates.userId, ownerId) : undefined)
    .orderBy(asc(documentStates.id));
  const documentSubtypes = new Map(
    (await db.select().from(documents)).map((row) => [row.documentStateId, row]),
  );
  for (const row of documentRows) {
    const nodeId = legacyNodeId(row.userId, 'document', row.id);
    const existing = documentSubtypes.get(row.id);
    if (existing && existing.updatedAt >= row.updatedAt && row.nodeId === nodeId) continue;
    const settings = (row.settings ?? {}) as { comments?: unknown };
    await db.transaction(async (tx) => {
      await tx.update(documentStates).set({ nodeId }).where(eq(documentStates.id, row.id));
      await syncDocumentSubtype(tx, {
        nodeId,
        workspaceId: row.workspaceId,
        documentStateId: row.id,
        mode: row.mode,
        content: row.content,
        sourceText: row.sourceText,
        comments: Array.isArray(settings.comments) ? (settings.comments as never[]) : [],
        authorId: row.userId,
        now: row.updatedAt,
      });
    });
    synced += 1;
  }
  const sheetRows = await db
    .select()
    .from(sheetWorkbooks)
    .where(ownerId ? eq(sheetWorkbooks.userId, ownerId) : undefined)
    .orderBy(asc(sheetWorkbooks.id));
  const sheetSubtypes = new Map(
    (await db.select().from(sheets)).map((row) => [row.sheetWorkbookId, row]),
  );
  for (const row of sheetRows) {
    const nodeId = legacyNodeId(row.userId, 'sheet', row.id);
    const existing = sheetSubtypes.get(row.id);
    if (existing && existing.updatedAt >= row.updatedAt && row.nodeId === nodeId) continue;
    await db.transaction(async (tx) => {
      await tx.update(sheetWorkbooks).set({ nodeId }).where(eq(sheetWorkbooks.id, row.id));
      await syncSheetSubtype(tx, {
        nodeId,
        workspaceId: row.workspaceId,
        sheetWorkbookId: row.id,
        workbook: row.workbook as never,
        now: row.updatedAt,
      });
    });
    synced += 1;
  }
  return synced;
}
