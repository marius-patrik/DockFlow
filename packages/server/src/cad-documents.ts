import type { CadDesign, CadDocumentMeta } from '@dockflow/plugin-cad/functions/cad-types';
import {
  CAD_COLLAB_PREFIX,
  isCadCollabRowName,
} from '@dockflow/plugin-cad/functions/collaboration';
import {
  CAD_RECOVERY_PREFIX,
  CAD_TEMPLATES,
  type CadLibraryEntry,
  cadDesignFromTemplate,
  cadDesignThumbnailSvg,
  cadProjectTree,
  cadRecentDesigns,
  cadRecoveryOffer,
  normalizeCadDocumentMeta,
  searchCadLibrary,
  validateCustomProperties,
} from '@dockflow/plugin-cad/functions/documents';
import { CAD_VERSION_PREFIX, isCadVersionRowName } from '@dockflow/plugin-cad/functions/versioning';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, like, sql } from 'drizzle-orm';
import { z } from 'zod';
import { designInput, documentMetaInput } from './cad-input';
import { syncCadProject } from './cad-project-metadata';
import { creatorListWhere } from './creator-list-where';
import { cadDesigns } from './db/schema';
import { legacyNodeId } from './legacy-node-id';
import { restoreNode } from './node-trash';
import { removeNodeIdentity, syncNodeIdentity, trashNodeIdentity } from './nodes-writer';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';

/**
 * Documents & projects procedures (Fusion parity §1): templates,
 * library search/recent/pinned/trash, properties + document settings,
 * projects/folders, save-as/copy, crash-recovery snapshots. Metadata
 * lives in the design document; recovery snapshots are hidden rows.
 * Auto-exposed as MCP tools (dockflow_cad_documents_*) like the rest.
 */

type Row = typeof cadDesigns.$inferSelect;

function metaOf(row: Row): CadDocumentMeta {
  return normalizeCadDocumentMeta((row.document as CadDesign)?.documentMeta);
}

function isRecoveryRow(row: Row): boolean {
  return row.name.startsWith(CAD_RECOVERY_PREFIX);
}

function toEntry(row: Row): CadLibraryEntry {
  const design = row.document as CadDesign;
  return {
    id: row.id,
    name: row.name,
    ownerId: row.userId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    meta: metaOf(row),
    materialId: design?.bodyMaterialId ?? null,
    featureCount: design?.features?.length ?? 0,
    thumbnailSvg: cadDesignThumbnailSvg(
      design ?? { version: 1, units: 'mm', features: [] },
      row.name,
    ),
  };
}

async function ownedRows(userId: string, excludeNodeTrashed = false): Promise<Row[]> {
  const db = requireDb();
  const rows = await db
    .select()
    .from(cadDesigns)
    .where(
      and(
        excludeNodeTrashed
          ? creatorListWhere({
              userId: cadDesigns.userId,
              updatedAt: cadDesigns.updatedAt,
              id: cadDesigns.id,
              ownerId: userId,
              kind: 'cad',
              cursor: null,
            })
          : eq(cadDesigns.userId, userId),
        // Hidden rows excluded in SQL, not after loading them: every
        // save mints a version row holding a full document copy, so
        // filtering in JS made the library load every version.
        sql`not starts_with(${cadDesigns.name}, ${CAD_RECOVERY_PREFIX})`,
        sql`not starts_with(${cadDesigns.name}, ${CAD_COLLAB_PREFIX})`,
        sql`${cadDesigns.name} !~ ${`^${CAD_VERSION_PREFIX}[0-9]+:[0-9]+$`}`,
      ),
    )
    .orderBy(desc(cadDesigns.updatedAt), desc(cadDesigns.id));
  return rows.filter(
    (row) => !isRecoveryRow(row) && !isCadVersionRowName(row.name) && !isCadCollabRowName(row.name),
  );
}

async function ownedRow(userId: string, id: number): Promise<Row> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(cadDesigns)
    .where(and(eq(cadDesigns.id, id), eq(cadDesigns.userId, userId)))
    .limit(1);
  if (!row || isRecoveryRow(row) || isCadVersionRowName(row.name) || isCadCollabRowName(row.name)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
  }
  return row;
}

async function writeMeta(row: Row, meta: CadDocumentMeta, name?: string): Promise<Row> {
  const db = requireDb();
  const design = { ...(row.document as CadDesign), documentMeta: meta };
  const [updated] = await db
    .update(cadDesigns)
    .set({ document: design, updatedAt: new Date(), ...(name ? { name } : {}) })
    .where(eq(cadDesigns.id, row.id))
    .returning();
  return updated!;
}

function assertWritable(meta: CadDocumentMeta) {
  if (meta.readOnly) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Design is read-only; save a copy to edit it',
    });
  }
}

const idInput = z.object({ id: z.number().int().positive() });

export const cadDocumentsRouter = t.router({
  templates: protectedProcedure.query(async () => CAD_TEMPLATES),

  createFromTemplate: protectedProcedure
    .input(
      z.object({
        templateId: z.string().max(60),
        name: z.string().trim().min(1).max(200),
        project: z.string().max(120).optional(),
        folder: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const design = cadDesignFromTemplate(input.templateId);
      const meta = normalizeCadDocumentMeta(design.documentMeta);
      meta.project = input.project?.trim() ?? '';
      meta.folder = input.folder?.trim() ?? '';
      meta.lastOpenedAt = new Date().toISOString();
      design.documentMeta = meta;
      const [row] = await db
        .insert(cadDesigns)
        .values({ userId: ctx.session.user.id, name: input.name, document: design })
        .returning();
      if (!row) throw new Error('row write returned no row');
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'cad',
        sourceId: row.id,
        name: row.name,
      });
      await syncCadProject(db, {
        ownerId: ctx.session.user.id,
        cadDesignId: row.id,
        document: row.document,
      });
      return {
        id: row.id,
        name: row.name,
        document: design,
        updatedAt: row.updatedAt.toISOString(),
      };
    }),

  library: protectedProcedure
    .input(
      z.object({
        search: z.string().max(200).optional(),
        project: z.string().max(120).optional(),
        folder: z.string().max(200).optional(),
        includeTrashed: z.boolean().optional(),
        includeArchived: z.boolean().optional(),
        modifiedAfter: z.string().max(64).optional(),
        modifiedBefore: z.string().max(64).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      // Node-trashed designs (kind-panel delete) leave the
      // library in SQL (§22 anti-join) unless the caller
      // asked for the trash view. The library aggregates
      // (recent/projects/trash count) over the whole set, so
      // it keeps its shape rather than paging.
      const rows = await ownedRows(ctx.session.user.id, !input.includeTrashed);
      const entries = rows.map(toEntry);
      return {
        designs: searchCadLibrary(entries, input),
        recent: cadRecentDesigns(entries),
        projects: cadProjectTree(entries),
        trashCount: entries.filter((entry) => entry.meta.trashedAt).length,
      };
    }),

  /** Mark opened (recent list) and return the design, read-only aware. */
  open: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await ownedRow(ctx.session.user.id, input.id);
    const meta = metaOf(row);
    if (meta.trashedAt) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Design is in the trash; restore it first',
      });
    }
    meta.lastOpenedAt = new Date().toISOString();
    meta.hiddenFromRecent = false;
    const updated = await writeMeta(row, meta);
    return {
      id: updated.id,
      name: updated.name,
      document: updated.document as CadDesign,
      updatedAt: updated.updatedAt.toISOString(),
      readOnly: meta.readOnly,
    };
  }),

  updateMeta: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), meta: documentMetaInput }))
    .mutation(async ({ ctx, input }) => {
      const row = await ownedRow(ctx.session.user.id, input.id);
      assertWritable(metaOf(row));
      const meta = normalizeCadDocumentMeta(input.meta);
      const errors = validateCustomProperties(meta.customProperties);
      if (errors.length > 0) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Custom property "${errors[0]?.name}" ${errors[0]?.error}`,
        });
      }
      const updated = await writeMeta(row, meta);
      return toEntry(updated);
    }),

  setPinned: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), pinned: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const row = await ownedRow(ctx.session.user.id, input.id);
      const meta = metaOf(row);
      meta.pinned = input.pinned;
      return toEntry(await writeMeta(row, meta));
    }),

  trash: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await ownedRow(ctx.session.user.id, input.id);
    const meta = metaOf(row);
    meta.trashedAt = new Date().toISOString();
    meta.pinned = false;
    const entry = toEntry(await writeMeta(row, meta));
    // The unified Trash dialog lists the same bin via the node.
    await trashNodeIdentity(requireDb(), {
      ownerId: ctx.session.user.id,
      kind: 'cad',
      sourceId: row.id,
      name: row.name,
    });
    return entry;
  }),

  restore: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await ownedRow(ctx.session.user.id, input.id);
    const meta = metaOf(row);
    meta.trashedAt = undefined;
    const entry = toEntry(await writeMeta(row, meta));
    // Clearing the kind-local stamp also restores the node identity,
    // so the design leaves the unified trash at the same time.
    await restoreNode(requireDb(), {
      ownerId: ctx.session.user.id,
      nodeId: legacyNodeId(ctx.session.user.id, 'cad', row.id),
    });
    return entry;
  }),

  purge: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await ownedRow(ctx.session.user.id, input.id);
    if (!metaOf(row).trashedAt) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only trashed designs can be purged' });
    }
    const db = requireDb();
    await db.delete(cadDesigns).where(eq(cadDesigns.id, row.id));
    await removeNodeIdentity(db, {
      ownerId: ctx.session.user.id,
      kind: 'cad',
      sourceId: row.id,
    });
    await db
      .delete(cadDesigns)
      .where(
        and(
          eq(cadDesigns.userId, ctx.session.user.id),
          eq(cadDesigns.name, `${CAD_RECOVERY_PREFIX}${row.id}`),
        ),
      );
    await db
      .delete(cadDesigns)
      .where(
        and(
          eq(cadDesigns.userId, ctx.session.user.id),
          like(cadDesigns.name, `${CAD_VERSION_PREFIX}${row.id}:%`),
        ),
      );
    return { purged: true };
  }),

  /** Save a Copy / open copy: duplicate, optionally read-only. */
  saveCopy: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(1).max(200).optional(),
        readOnly: z.boolean().optional(),
        project: z.string().max(120).optional(),
        folder: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await ownedRow(ctx.session.user.id, input.id);
      const design = structuredClone(row.document) as CadDesign;
      const meta = normalizeCadDocumentMeta(design.documentMeta);
      meta.trashedAt = undefined;
      meta.pinned = false;
      meta.readOnly = input.readOnly ?? false;
      if (input.project !== undefined) meta.project = input.project.trim();
      if (input.folder !== undefined) meta.folder = input.folder.trim();
      meta.lastOpenedAt = new Date().toISOString();
      design.documentMeta = meta;
      const db = requireDb();
      const [copy] = await db
        .insert(cadDesigns)
        .values({
          userId: ctx.session.user.id,
          name: input.name ?? `${row.name} copy`,
          document: design,
        })
        .returning();
      return {
        id: copy?.id,
        name: copy?.name,
        document: design,
        updatedAt: copy?.updatedAt.toISOString(),
      };
    }),

  /** Save As: rename + move the design itself. */
  saveAs: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(1).max(200),
        project: z.string().max(120).optional(),
        folder: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await ownedRow(ctx.session.user.id, input.id);
      const meta = metaOf(row);
      assertWritable(meta);
      if (input.project !== undefined) meta.project = input.project.trim();
      if (input.folder !== undefined) meta.folder = input.folder.trim();
      return toEntry(await writeMeta(row, meta, input.name));
    }),

  /** Project create/rename/archive/delete (delete trashes its designs). */
  projectOp: protectedProcedure
    .input(
      z.object({
        op: z.enum(['create', 'rename', 'archive', 'unarchive', 'delete']),
        project: z.string().trim().min(1).max(120),
        renameTo: z.string().trim().min(1).max(120).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const rows = (await ownedRows(ctx.session.user.id)).filter(
        (row) => (metaOf(row).project || 'Untitled project') === input.project,
      );
      if (input.op === 'create') {
        if (rows.length > 0) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Project already exists' });
        }
        const db = requireDb();
        const design = cadDesignFromTemplate('parametric-metric');
        const meta = normalizeCadDocumentMeta(design.documentMeta);
        meta.project = input.project;
        design.documentMeta = meta;
        const [row] = await db
          .insert(cadDesigns)
          .values({ userId: ctx.session.user.id, name: 'Untitled design', document: design })
          .returning();
        return { affected: 1, createdDesignId: row?.id };
      }
      if (rows.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found' });
      }
      for (const row of rows) {
        const meta = metaOf(row);
        if (input.op === 'rename') {
          if (!input.renameTo) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'renameTo is required' });
          }
          meta.project = input.renameTo;
        } else if (input.op === 'archive') meta.projectArchived = true;
        else if (input.op === 'unarchive') meta.projectArchived = false;
        else if (input.op === 'delete') {
          meta.trashedAt = new Date().toISOString();
          meta.pinned = false;
        }
        await writeMeta(row, meta);
      }
      return { affected: rows.length, createdDesignId: null };
    }),

  /** Folder create (via a design move), rename, move, delete (to root). */
  folderOp: protectedProcedure
    .input(
      z.object({
        op: z.enum(['rename', 'delete', 'move-design']),
        project: z.string().max(120),
        folder: z.string().trim().min(1).max(200),
        renameTo: z.string().trim().min(1).max(200).optional(),
        designId: z.number().int().positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.op === 'move-design') {
        if (!input.designId) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'designId is required' });
        }
        const row = await ownedRow(ctx.session.user.id, input.designId);
        const meta = metaOf(row);
        assertWritable(meta);
        meta.project = input.project.trim();
        meta.folder = input.folder;
        await writeMeta(row, meta);
        return { affected: 1 };
      }
      const rows = (await ownedRows(ctx.session.user.id)).filter((row) => {
        const meta = metaOf(row);
        return meta.project === input.project && meta.folder === input.folder;
      });
      for (const row of rows) {
        const meta = metaOf(row);
        meta.folder = input.op === 'rename' ? (input.renameTo ?? meta.folder) : '';
        await writeMeta(row, meta);
      }
      return { affected: rows.length };
    }),

  clearRecent: protectedProcedure.mutation(async ({ ctx }) => {
    const rows = await ownedRows(ctx.session.user.id);
    let affected = 0;
    for (const row of rows) {
      const meta = metaOf(row);
      if (!meta.hiddenFromRecent && !meta.pinned) {
        meta.hiddenFromRecent = true;
        await writeMeta(row, meta);
        affected += 1;
      }
    }
    return { affected };
  }),

  removeFromRecent: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await ownedRow(ctx.session.user.id, input.id);
    const meta = metaOf(row);
    meta.hiddenFromRecent = true;
    return toEntry(await writeMeta(row, meta));
  }),

  /* ---- crash recovery ---- */

  recoverySave: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await ownedRow(ctx.session.user.id, input.id);
      const name = `${CAD_RECOVERY_PREFIX}${input.id}`;
      const [existing] = await db
        .select()
        .from(cadDesigns)
        .where(and(eq(cadDesigns.userId, ctx.session.user.id), eq(cadDesigns.name, name)))
        .limit(1);
      if (existing) {
        const [updated] = await db
          .update(cadDesigns)
          .set({ document: input.document, updatedAt: new Date() })
          .where(eq(cadDesigns.id, existing.id))
          .returning();
        return { savedAt: updated?.updatedAt.toISOString() };
      }
      const [row] = await db
        .insert(cadDesigns)
        .values({ userId: ctx.session.user.id, name, document: input.document })
        .returning();
      return { savedAt: row?.updatedAt.toISOString() };
    }),

  recoveryStatus: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const db = requireDb();
    const design = await ownedRow(ctx.session.user.id, input.id);
    const [snapshot] = await db
      .select()
      .from(cadDesigns)
      .where(
        and(
          eq(cadDesigns.userId, ctx.session.user.id),
          like(cadDesigns.name, `${CAD_RECOVERY_PREFIX}${input.id}`),
        ),
      )
      .limit(1);
    const snapshotAt = snapshot?.updatedAt.toISOString() ?? null;
    return {
      snapshotAt,
      ...cadRecoveryOffer(snapshotAt, design.updatedAt.toISOString()),
    };
  }),

  recoveryRestore: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const design = await ownedRow(ctx.session.user.id, input.id);
    assertWritable(metaOf(design));
    const [snapshot] = await db
      .select()
      .from(cadDesigns)
      .where(
        and(
          eq(cadDesigns.userId, ctx.session.user.id),
          eq(cadDesigns.name, `${CAD_RECOVERY_PREFIX}${input.id}`),
        ),
      )
      .limit(1);
    if (!snapshot) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'No recovery snapshot' });
    }
    const [updated] = await db
      .update(cadDesigns)
      .set({ document: snapshot.document, updatedAt: new Date() })
      .where(eq(cadDesigns.id, design.id))
      .returning();
    await db.delete(cadDesigns).where(eq(cadDesigns.id, snapshot.id));
    return {
      id: updated?.id,
      name: updated?.name,
      document: updated?.document as CadDesign,
      updatedAt: updated?.updatedAt.toISOString(),
    };
  }),

  recoveryDiscard: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    await ownedRow(ctx.session.user.id, input.id);
    await db
      .delete(cadDesigns)
      .where(
        and(
          eq(cadDesigns.userId, ctx.session.user.id),
          eq(cadDesigns.name, `${CAD_RECOVERY_PREFIX}${input.id}`),
        ),
      );
    return { discarded: true };
  }),
});
