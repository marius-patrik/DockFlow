import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { CadDesign, CadVersionInfo } from '@dockflow/plugin-cad/functions/cad-types';
import {
  cadDesignThumbnailSvg,
  normalizeCadDocumentMeta,
} from '@dockflow/plugin-cad/functions/documents';
import {
  CAD_VERSION_PREFIX,
  cadBranchNameError,
  cadDesignContentHash,
  cadReferenceStatus,
  cadVersionRowName,
  cadWhereUsed,
  diffCadDesigns,
  isCadVersionRowName,
  mergeCadDesigns,
  normalizeCadVersionInfo,
  normalizeCadVersioning,
  parseCadVersionRowName,
} from '@dockflow/plugin-cad/functions/versioning';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray, like, sql } from 'drizzle-orm';
import { z } from 'zod';
import { cadDesigns } from './db/schema';
import { encodeTupleCursor } from './encode-tuple-cursor';
import { keysetPage } from './keyset-page';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { requireTupleCursor } from './require-keyset-cursor';

/**
 * Versioning & branching procedures (Fusion parity §1): every save a
 * version, preview/restore/annotate, compare, branch + feature-level
 * merge with conflict report, external-reference pinning and
 * where-used. Snapshots are hidden `cad_designs` rows named
 * `__version__:<designId>:<n>`. Auto-exposed as MCP tools
 * (dockflow_cad_versioning_*) like the rest.
 */

type Row = typeof cadDesigns.$inferSelect;

export interface CadVersionAuthor {
  id: string;
  name?: string | null;
  email?: string | null;
}

function authorName(author: CadVersionAuthor): string {
  return author.name?.trim() || author.email?.trim() || author.id;
}

async function liveRow(userId: string, id: number): Promise<Row> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(cadDesigns)
    .where(and(eq(cadDesigns.id, id), eq(cadDesigns.userId, userId)))
    .limit(1);
  if (!row || isCadVersionRowName(row.name)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
  }
  return row;
}

/**
 * Version rows projected to what listing needs: name, the stored
 * versionInfo and the feature count. Selecting whole rows loaded
 * every version's full document (a panel-grown design is ~450 KB,
 * one version per save) on every list/latest/snapshot read, so the
 * cost grew with version count until each CAD click's save spent
 * the smoke settle cap waiting on it. Documents are fetched only
 * for the page actually returned (thumbnails) or a named version.
 */
async function versionInfoRows(userId: string, designId: number) {
  const db = requireDb();
  const rows = await db
    .select({
      id: cadDesigns.id,
      name: cadDesigns.name,
      versionInfo: sql<unknown>`${cadDesigns.document} -> 'versionInfo'`,
      featureCount: sql<number>`case when jsonb_typeof(${cadDesigns.document} -> 'features') = 'array' then jsonb_array_length(${cadDesigns.document} -> 'features') else 0 end`,
    })
    .from(cadDesigns)
    .where(
      and(
        eq(cadDesigns.userId, userId),
        like(cadDesigns.name, `${CAD_VERSION_PREFIX}${designId}:%`),
      ),
    )
    .orderBy(desc(cadDesigns.id));
  return rows
    .filter((row) => parseCadVersionRowName(row.name)?.designId === designId)
    .sort(
      (a, b) =>
        (parseCadVersionRowName(b.name)?.version ?? 0) -
        (parseCadVersionRowName(a.name)?.version ?? 0),
    );
}

function infoOf(row: Row): CadVersionInfo | null {
  return normalizeCadVersionInfo((row.document as CadDesign)?.versionInfo);
}

async function latestVersion(userId: string, designId: number): Promise<number | null> {
  const db = requireDb();
  const rows = await db
    .select({ name: cadDesigns.name })
    .from(cadDesigns)
    .where(
      and(
        eq(cadDesigns.userId, userId),
        like(cadDesigns.name, `${CAD_VERSION_PREFIX}${designId}:%`),
      ),
    );
  let latest: number | null = null;
  for (const row of rows) {
    const parsed = parseCadVersionRowName(row.name);
    if (parsed?.designId === designId && (latest === null || parsed.version > latest))
      latest = parsed.version;
  }
  return latest;
}

async function versionRow(userId: string, designId: number, version: number): Promise<Row> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(cadDesigns)
    .where(
      and(eq(cadDesigns.userId, userId), eq(cadDesigns.name, cadVersionRowName(designId, version))),
    )
    .limit(1);
  if (!row) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: `Version ${version} of design ${designId} not found`,
    });
  }
  return row;
}

/**
 * Snapshot a design as its next version. Identical content to the
 * latest version does not mint a new one (returns the existing info),
 * unless a comment/milestone is being attached.
 */
export async function snapshotCadVersion(
  author: CadVersionAuthor,
  designId: number,
  design: CadDesign,
  options: {
    source: CadVersionInfo['source'];
    comment?: string | undefined;
    milestone?: boolean | undefined;
    force?: boolean | undefined;
  },
): Promise<{ info: CadVersionInfo; created: boolean }> {
  const db = requireDb();
  const { versionInfo: _stripped, ...content } = design;
  const contentHash = cadDesignContentHash(content as CadDesign);
  // Latest version's info only: loading version rows (each a full
  // document) on every save made save cost grow with version count.
  const [latestRow] = await db
    .select({
      name: cadDesigns.name,
      versionInfo: sql<unknown>`${cadDesigns.document} -> 'versionInfo'`,
    })
    .from(cadDesigns)
    .where(
      and(
        eq(cadDesigns.userId, author.id),
        like(cadDesigns.name, `${CAD_VERSION_PREFIX}${designId}:%`),
      ),
    )
    .orderBy(desc(cadDesigns.id))
    .limit(1);
  const latest =
    latestRow && parseCadVersionRowName(latestRow.name)?.designId === designId
      ? normalizeCadVersionInfo(latestRow.versionInfo)
      : null;
  if (
    latest &&
    latest.contentHash === contentHash &&
    !options.force &&
    !options.comment &&
    !options.milestone
  ) {
    return { info: latest, created: false };
  }
  const version = (latest?.version ?? 0) + 1;
  const info: CadVersionInfo = {
    designId,
    version,
    branch: normalizeCadVersioning(content.versioning).branchName,
    authorId: author.id,
    authorName: authorName(author),
    comment: options.comment?.slice(0, 500) ?? '',
    milestone: options.milestone === true,
    source: options.source,
    createdAt: new Date().toISOString(),
    contentHash,
  };
  await db.insert(cadDesigns).values({
    userId: author.id,
    name: cadVersionRowName(designId, version),
    document: { ...content, versionInfo: info },
  });
  return { info, created: true };
}

function assertWritable(design: CadDesign) {
  if (normalizeCadDocumentMeta(design.documentMeta).readOnly) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Design is read-only; save a copy to edit it',
    });
  }
}

async function writeDesign(row: Row, design: CadDesign): Promise<Row> {
  const db = requireDb();
  const { versionInfo: _stripped, ...content } = design;
  const [updated] = await db
    .update(cadDesigns)
    .set({ document: content, updatedAt: new Date() })
    .where(eq(cadDesigns.id, row.id))
    .returning();
  return updated!;
}

const idInput = z.object({ id: z.number().int().positive() });
const versionInput = z.object({
  id: z.number().int().positive(),
  version: z.number().int().positive(),
});

export const cadVersioningRouter = t.router({
  list: protectedProcedure
    .input(
      idInput.extend({
        cursor: z.string().min(1).max(512).optional(),
        limit: z.number().int().min(1).max(100).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const row = await liveRow(ctx.session.user.id, input.id);
      const design = row.document as CadDesign;
      const rows = await versionInfoRows(ctx.session.user.id, input.id);
      // Keyset pagination on version desc (database.md §22). Page
      // first, then fetch documents only for the returned page's
      // thumbnails: thumbnailing every version before paging made
      // the list cost grow with version count.
      const limit = input.limit ?? 50;
      const cursor = requireTupleCursor(input.cursor);
      const infos = rows.flatMap((version) => {
        const info = normalizeCadVersionInfo(version.versionInfo);
        return info ? [{ ...info, featureCount: version.featureCount, rowId: version.id }] : [];
      });
      const afterCursor = cursor
        ? infos.filter((info) => info.version < Number(cursor.key))
        : infos;
      const page = keysetPage(
        afterCursor.slice(0, limit + 1),
        limit,
        (info) => ({ key: String(info.version), id: String(info.version) }),
        encodeTupleCursor,
      );
      const db = requireDb();
      const pageDocuments = page.items.length
        ? await db
            .select({ id: cadDesigns.id, document: cadDesigns.document })
            .from(cadDesigns)
            .where(
              and(
                eq(cadDesigns.userId, ctx.session.user.id),
                inArray(
                  cadDesigns.id,
                  page.items.map((info) => info.rowId),
                ),
              ),
            )
        : [];
      const documentById = new Map(pageDocuments.map((entry) => [entry.id, entry.document]));
      return {
        designId: input.id,
        name: row.name,
        branch: normalizeCadVersioning(design.versioning).branchName,
        branchedFrom: normalizeCadVersioning(design.versioning).branchedFrom ?? null,
        currentHash: cadDesignContentHash(design),
        versions: page.items.map(({ rowId, ...info }) => ({
          ...info,
          thumbnailSvg: cadDesignThumbnailSvg(
            (documentById.get(rowId) as CadDesign | undefined) ?? {
              version: 1,
              units: 'mm',
              features: [],
            },
            row.name,
          ),
        })),
        nextCursor: page.nextCursor,
      };
    }),

  snapshot: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        comment: z.string().max(500).optional(),
        milestone: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await liveRow(ctx.session.user.id, input.id);
      return snapshotCadVersion(ctx.session.user, input.id, row.document as CadDesign, {
        source: 'manual',
        comment: input.comment,
        milestone: input.milestone,
      });
    }),

  preview: protectedProcedure.input(versionInput).query(async ({ ctx, input }) => {
    const row = await liveRow(ctx.session.user.id, input.id);
    const snapshot = await versionRow(ctx.session.user.id, input.id, input.version);
    const design = structuredClone(snapshot.document) as CadDesign;
    const meta = normalizeCadDocumentMeta(design.documentMeta);
    meta.readOnly = true;
    design.documentMeta = meta;
    return {
      id: row.id,
      name: `${row.name} (v${input.version})`,
      document: design,
      info: infoOf(snapshot),
      readOnly: true,
    };
  }),

  restore: protectedProcedure.input(versionInput).mutation(async ({ ctx, input }) => {
    const row = await liveRow(ctx.session.user.id, input.id);
    const current = row.document as CadDesign;
    assertWritable(current);
    const snapshot = await versionRow(ctx.session.user.id, input.id, input.version);
    const restored = structuredClone(snapshot.document) as CadDesign;
    // Placement/identity metadata stays with the live design; content
    // (features, parameters, studies…) comes from the version.
    restored.documentMeta = current.documentMeta;
    restored.versioning = current.versioning;
    const updated = await writeDesign(row, restored);
    const { info } = await snapshotCadVersion(ctx.session.user, input.id, restored, {
      source: 'restore',
      comment: `Restored v${input.version}`,
      force: true,
    });
    return {
      id: updated.id,
      name: updated.name,
      document: updated.document as CadDesign,
      updatedAt: updated.updatedAt.toISOString(),
      version: info,
    };
  }),

  annotate: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        version: z.number().int().positive(),
        comment: z.string().max(500).optional(),
        milestone: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await liveRow(ctx.session.user.id, input.id);
      const snapshot = await versionRow(ctx.session.user.id, input.id, input.version);
      const design = structuredClone(snapshot.document) as CadDesign;
      const info = infoOf(snapshot);
      if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: 'Version metadata missing' });
      if (input.comment !== undefined) info.comment = input.comment;
      if (input.milestone !== undefined) info.milestone = input.milestone;
      design.versionInfo = info;
      const db = requireDb();
      await db.update(cadDesigns).set({ document: design }).where(eq(cadDesigns.id, snapshot.id));
      return info;
    }),

  compare: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        fromVersion: z.number().int().positive(),
        toVersion: z.number().int().positive().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const row = await liveRow(ctx.session.user.id, input.id);
      const from = await versionRow(ctx.session.user.id, input.id, input.fromVersion);
      const to = input.toVersion
        ? await versionRow(ctx.session.user.id, input.id, input.toVersion)
        : row;
      return {
        fromVersion: input.fromVersion,
        toVersion: input.toVersion ?? null,
        diff: diffCadDesigns(from.document as CadDesign, to.document as CadDesign),
        fromThumbnailSvg: cadDesignThumbnailSvg(from.document as CadDesign, row.name),
        toThumbnailSvg: cadDesignThumbnailSvg(to.document as CadDesign, row.name),
      };
    }),

  branch: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        branchName: z.string().trim().min(1).max(80),
        fromVersion: z.number().int().positive().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const error = cadBranchNameError(input.branchName);
      if (error) throw new TRPCError({ code: 'BAD_REQUEST', message: error });
      const row = await liveRow(ctx.session.user.id, input.id);
      const sourceDesign = input.fromVersion
        ? (structuredClone(
            (await versionRow(ctx.session.user.id, input.id, input.fromVersion)).document,
          ) as CadDesign)
        : (structuredClone(row.document) as CadDesign);
      const baseVersion =
        input.fromVersion ??
        (
          await snapshotCadVersion(ctx.session.user, input.id, row.document as CadDesign, {
            source: 'save',
          })
        ).info.version;
      const { versionInfo: _stripped, ...content } = sourceDesign;
      const design = content as CadDesign;
      const meta = normalizeCadDocumentMeta(design.documentMeta);
      meta.readOnly = false;
      meta.pinned = false;
      delete meta.trashedAt;
      meta.lastOpenedAt = new Date().toISOString();
      design.documentMeta = meta;
      design.versioning = {
        branchName: input.branchName,
        branchedFrom: {
          designId: input.id,
          version: baseVersion,
          branch: normalizeCadVersioning(sourceDesign.versioning).branchName,
        },
        referencePins: normalizeCadVersioning(sourceDesign.versioning).referencePins,
      };
      const db = requireDb();
      const [branchRow] = await db
        .insert(cadDesigns)
        .values({
          userId: ctx.session.user.id,
          name: `${row.name} (${input.branchName})`.slice(0, 200),
          document: design,
        })
        .returning();
      const { info } = await snapshotCadVersion(ctx.session.user, branchRow!.id, design, {
        source: 'branch',
        comment: `Branched from ${row.name} v${baseVersion}`,
        force: true,
      });
      return {
        id: branchRow!.id,
        name: branchRow!.name,
        document: design,
        updatedAt: branchRow!.updatedAt.toISOString(),
        version: info,
      };
    }),

  mergePreview: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), sourceId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const { base, ours, theirs } = await mergeInputs(ctx.session.user.id, input);
      const merged = mergeCadDesigns(base, ours, theirs);
      return {
        conflicts: merged.conflicts,
        applied: merged.applied,
        diff: diffCadDesigns(ours, merged.design),
      };
    }),

  merge: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        sourceId: z.number().int().positive(),
        resolutions: z.record(z.string().max(160), z.enum(['ours', 'theirs'])).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await liveRow(ctx.session.user.id, input.id);
      assertWritable(row.document as CadDesign);
      const { base, ours, theirs, sourceName } = await mergeInputs(ctx.session.user.id, input);
      const merged = mergeCadDesigns(base, ours, theirs, input.resolutions ?? {});
      merged.design.versioning = (row.document as CadDesign).versioning;
      merged.design.documentMeta = (row.document as CadDesign).documentMeta;
      const updated = await writeDesign(row, merged.design);
      const { info } = await snapshotCadVersion(ctx.session.user, input.id, merged.design, {
        source: 'merge',
        comment: `Merged ${sourceName}`,
        force: true,
      });
      return {
        id: updated.id,
        name: updated.name,
        document: updated.document as CadDesign,
        updatedAt: updated.updatedAt.toISOString(),
        version: info,
        conflicts: merged.conflicts,
        applied: merged.applied,
      };
    }),

  references: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const row = await liveRow(ctx.session.user.id, input.id);
    const design = row.document as CadDesign;
    const latestByDesignId = new Map<number, number>();
    for (const definition of design.componentDefinitions ?? []) {
      if (definition.externalDesignId !== undefined) {
        const latest = await latestVersion(ctx.session.user.id, definition.externalDesignId);
        if (latest !== null) latestByDesignId.set(definition.externalDesignId, latest);
      }
    }
    const statuses = cadReferenceStatus(design, latestByDesignId);
    const names = new Map<number, string>();
    for (const status of statuses) {
      const target = await liveRow(ctx.session.user.id, status.designId).catch((error: unknown) => {
        ignoreCaughtError(
          'references in cad versioning',
          error,
          'optional status query; the fallback reports unknown',
        );
        return null;
      });
      names.set(status.designId, target?.name ?? `Design ${status.designId}`);
    }
    return {
      references: statuses.map((status) => ({
        ...status,
        designName: names.get(status.designId) ?? '',
      })),
      outOfDateCount: statuses.filter((status) => status.outOfDate).length,
    };
  }),

  pinReference: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        definitionId: z.string().min(1).max(120),
        version: z.number().int().positive().nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await liveRow(ctx.session.user.id, input.id);
      const design = structuredClone(row.document) as CadDesign;
      assertWritable(design);
      const definition = (design.componentDefinitions ?? []).find(
        (entry) => entry.id === input.definitionId && entry.externalDesignId !== undefined,
      );
      if (!definition?.externalDesignId) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Component definition is not an external reference',
        });
      }
      const versioning = normalizeCadVersioning(design.versioning);
      if (input.version === null) {
        delete versioning.referencePins[input.definitionId];
      } else {
        await versionRow(ctx.session.user.id, definition.externalDesignId, input.version);
        versioning.referencePins[input.definitionId] = {
          designId: definition.externalDesignId,
          version: input.version,
        };
      }
      design.versioning = versioning;
      const updated = await writeDesign(row, design);
      return {
        id: updated.id,
        document: updated.document as CadDesign,
        updatedAt: updated.updatedAt.toISOString(),
        referencePins: versioning.referencePins,
      };
    }),

  updateReferences: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await liveRow(ctx.session.user.id, input.id);
    const design = structuredClone(row.document) as CadDesign;
    assertWritable(design);
    const versioning = normalizeCadVersioning(design.versioning);
    const changes: Array<{
      definitionId: string;
      designId: number;
      fromVersion: number | null;
      toVersion: number;
      diff: ReturnType<typeof diffCadDesigns> | null;
    }> = [];
    for (const definition of design.componentDefinitions ?? []) {
      if (definition.externalDesignId === undefined) continue;
      const latest = await latestVersion(ctx.session.user.id, definition.externalDesignId);
      if (latest === null) continue;
      const pinned = versioning.referencePins[definition.id]?.version ?? null;
      if (pinned === latest) continue;
      let diff: ReturnType<typeof diffCadDesigns> | null = null;
      if (pinned !== null) {
        const from = await versionRow(ctx.session.user.id, definition.externalDesignId, pinned);
        const to = await versionRow(ctx.session.user.id, definition.externalDesignId, latest);
        diff = diffCadDesigns(from.document as CadDesign, to.document as CadDesign);
      }
      versioning.referencePins[definition.id] = {
        designId: definition.externalDesignId,
        version: latest,
      };
      changes.push({
        definitionId: definition.id,
        designId: definition.externalDesignId,
        fromVersion: pinned,
        toVersion: latest,
        diff,
      });
    }
    design.versioning = versioning;
    const updated = await writeDesign(row, design);
    return {
      id: updated.id,
      document: updated.document as CadDesign,
      updatedAt: updated.updatedAt.toISOString(),
      changes,
    };
  }),

  whereUsed: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    await liveRow(ctx.session.user.id, input.id);
    const db = requireDb();
    // Only the two document fields cadWhereUsed reads, version rows
    // excluded in SQL: selecting whole rows loaded every saved
    // version document on panel mount.
    const rows = await db
      .select({
        id: cadDesigns.id,
        name: cadDesigns.name,
        componentDefinitions: sql<unknown>`${cadDesigns.document} -> 'componentDefinitions'`,
        versioning: sql<unknown>`${cadDesigns.document} -> 'versioning'`,
      })
      .from(cadDesigns)
      .where(
        and(
          eq(cadDesigns.userId, ctx.session.user.id),
          sql`${cadDesigns.name} !~ ${`^${CAD_VERSION_PREFIX}[0-9]+:[0-9]+$`}`,
        ),
      );
    const entries = rows
      .filter((row) => !isCadVersionRowName(row.name))
      .map((row) => ({
        id: row.id,
        name: row.name,
        design: {
          componentDefinitions: row.componentDefinitions,
          versioning: row.versioning,
        } as CadDesign,
      }));
    return { usedBy: cadWhereUsed(input.id, entries) };
  }),
});

async function mergeInputs(
  userId: string,
  input: { id: number; sourceId: number },
): Promise<{ base: CadDesign; ours: CadDesign; theirs: CadDesign; sourceName: string }> {
  if (input.id === input.sourceId) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot merge a design into itself' });
  }
  const target = await liveRow(userId, input.id);
  const source = await liveRow(userId, input.sourceId);
  const sourceDesign = source.document as CadDesign;
  const branchedFrom = normalizeCadVersioning(sourceDesign.versioning).branchedFrom;
  if (!branchedFrom || branchedFrom.designId !== input.id) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Source design is not a branch of this design',
    });
  }
  const baseRow = await versionRow(userId, input.id, branchedFrom.version);
  return {
    base: baseRow.document as CadDesign,
    ours: target.document as CadDesign,
    theirs: sourceDesign,
    sourceName: source.name,
  };
}
