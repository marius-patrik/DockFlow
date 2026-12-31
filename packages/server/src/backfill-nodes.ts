import { asc } from 'drizzle-orm';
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
import { BATCH, type Db, type NodeBackfillResult, type NodeBackfillSource } from './nodes-backfill';
import { planNodeBackfill } from './plan-node-backfill';

/**
 * Backfill node identity rows for every existing document type.
 * Batched inserts with ON CONFLICT DO NOTHING; safe to run on every
 * maintenance tick and concurrently with itself.
 */
export async function backfillNodes(
  db: Db,
  options: { ownerId?: string } = {},
): Promise<NodeBackfillResult> {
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
        .orderBy(asc(blenderScenes.id)),
    },
  ];

  const scoped = options.ownerId
    ? sources.map((source) => ({
        ...source,
        rows: source.rows.filter((row) => row.ownerId === options.ownerId),
      }))
    : sources;
  const result: NodeBackfillResult = { scanned: 0, inserted: 0, subtypesSynced: 0, byKind: {} };
  for (const source of scoped) {
    const planned = planNodeBackfill([source]);
    let inserted = 0;
    for (let offset = 0; offset < planned.length; offset += BATCH) {
      const batch = planned.slice(offset, offset + BATCH);
      const rows = await db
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
  return result;
}
