/** document router procedures, part 3 of 3 — merged by ../document.ts. */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { abstractNumXml } from '@dockflow/plugin-document/functions/abstract-num-xml';
import { applyNumberingValue } from '@dockflow/plugin-document/functions/apply-numbering-value';
import { levelMarker } from '@dockflow/plugin-document/functions/level-marker';
import {
  BUILTIN_LIST_STYLES,
  MULTILEVEL_GALLERY,
  numberDocumentBlocks,
} from '@dockflow/plugin-document/functions/lists';
import { normalizeMultilevel } from '@dockflow/plugin-document/functions/normalize-multilevel';
import { outlineNumber } from '@dockflow/plugin-document/functions/outline-number';
import { parseAbstractNumXml } from '@dockflow/plugin-document/functions/parse-abstract-num-xml';
import { promoteDemote } from '@dockflow/plugin-document/functions/promote-demote';
import { removeListStyle } from '@dockflow/plugin-document/functions/remove-list-style';
import { normalizeStyleSets } from '@dockflow/plugin-document/functions/style-sets/normalize-style-sets';
import { normalizeCustomStyles } from '@dockflow/plugin-document/functions/styles';
import { upsertListStyle } from '@dockflow/plugin-document/functions/upsert-list-style';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { appendDocUpdate } from '../append-doc-update';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { assertWriteBaseCurrent } from '../assert-write-base-current';
import { compactDocNode } from '../compact-doc-node';
import { convertToPdf } from '../convert-to-pdf';
import { creatorKeysetPage } from '../creator-keyset-page';
import { creatorListInput } from '../creator-list-input';
import { creatorListWhere } from '../creator-list-where';
import { documentStates } from '../db/document-schema';
import { decodeCreatorCursor } from '../decode-creator-cursor';
import {
  docSnapshotPolicyForUser,
  documentSnapshotProcedures,
} from '../document-snapshot-procedures';
import { PANDOC_FORMATS } from '../document-tools';
import { effectiveHost } from '../hosts/effective-host';
import { remoteExists } from '../hosts/remote-exists';
import { remoteReadBytes } from '../hosts/remote-read-bytes';
import { remoteWriteBytes } from '../hosts/remote-write-bytes';
import { isBinaryPandocFormat } from '../is-binary-pandoc-format';
import { missingToolMessage } from '../missing-tool-message';
import { syncDocumentSubtype } from '../node-subtypes';
import { syncNodeIdentity, trashNodeIdentity } from '../nodes-writer';
import { pandocConvert } from '../pandoc-convert';
import { ensurePersonalWorkspaceId } from '../personal-workspace';
import { hostProcedure, protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { replaceSearchChunks } from '../search-projection';
import { withTypstPreamble } from '../tiptap-typst';
import { toolVersions } from '../tool-versions';
import { typstCompile } from '../typst-compile';
import {
  assertDocumentPath,
  BINARY_EXTENSIONS,
  DOCUMENT_EXTENSIONS,
  designProcedures,
  extensionOf,
  fileKeyInput,
  MAX_FILE_BYTES,
  MAX_STATE_BYTES,
  MAX_UPLOAD_BASE64,
  pageSetupInput,
  printingProcedures,
  referencesProcedures,
  rowToState,
  sectionsProcedures,
  stateInput,
  toolError,
} from './shared';

export const documentProceduresPart03 = {
  /** Lists & multilevel (.agents/requirements/document-lists.md). */
  lists: t.router({
    catalogue: protectedProcedure.query(() => ({
      gallery: MULTILEVEL_GALLERY,
      styles: BUILTIN_LIST_STYLES,
    })),
    marker: protectedProcedure
      .input(
        z.object({
          def: z.record(z.string(), z.unknown()).optional(),
          galleryId: z.string().max(64).optional(),
          path: z.array(z.number().int().min(0).max(9999)).min(1).max(9),
        }),
      )
      .mutation(({ input }) => {
        const def = normalizeMultilevel(
          input.def ??
            MULTILEVEL_GALLERY.find((g) => g.id === input.galleryId) ??
            MULTILEVEL_GALLERY[0],
        );
        return { def, marker: levelMarker(def, input.path) };
      }),
    numberingValue: protectedProcedure
      .input(
        z.object({
          previous: z.number().int().min(0).max(9999),
          mode: z.enum(['new', 'continue', 'set']).optional(),
          value: z.number().int().min(0).max(9999).optional(),
        }),
      )
      .mutation(({ input }) => applyNumberingValue(input.previous, omitUndefined(input))),
    promoteDemote: protectedProcedure
      .input(
        z.object({
          items: z
            .array(z.object({ text: z.string().max(1000), level: z.number().int().min(0).max(8) }))
            .max(500),
          index: z.number().int().min(0).max(499),
          direction: z.union([z.literal(1), z.literal(-1)]),
        }),
      )
      .mutation(({ input }) => ({
        items: promoteDemote(input.items, input.index, input.direction),
      })),
    styleOp: protectedProcedure
      .input(
        z.object({
          op: z.enum(['upsert', 'remove']),
          styles: z.array(z.record(z.string(), z.unknown())).max(50).optional(),
          style: z.record(z.string(), z.unknown()).optional(),
          id: z.string().max(64).optional(),
        }),
      )
      .mutation(({ input }) => {
        const styles = (input.styles as never[]) ?? BUILTIN_LIST_STYLES;
        return {
          styles:
            input.op === 'remove'
              ? removeListStyle(styles as never, input.id ?? '')
              : upsertListStyle(styles as never, input.style as never),
        };
      }),
    outline: protectedProcedure
      .input(
        z.object({
          headings: z.array(z.object({ level: z.number().int().min(0).max(8) })).max(500),
          legal: z.boolean().optional(),
        }),
      )
      .mutation(({ input }) => ({ numbers: outlineNumber(input.headings, input.legal) })),
    numberDocument: protectedProcedure
      .input(
        z.object({
          def: z.record(z.string(), z.unknown()).optional(),
          galleryId: z.string().max(64).optional(),
          blocks: z.array(z.record(z.string(), z.unknown())).max(1000),
        }),
      )
      .mutation(({ input }) => ({
        results: numberDocumentBlocks(
          input.blocks,
          normalizeMultilevel(
            input.def ??
              MULTILEVEL_GALLERY.find((g) => g.id === input.galleryId) ??
              MULTILEVEL_GALLERY[4],
          ),
        ),
      })),
    abstractNum: protectedProcedure
      .input(
        z.object({
          def: z.record(z.string(), z.unknown()).optional(),
          galleryId: z.string().max(64).optional(),
          overrides: z.record(z.string(), z.number().int().min(0).max(9999)).optional(),
        }),
      )
      .mutation(({ input }) => ({
        xml: abstractNumXml(
          normalizeMultilevel(
            input.def ??
              MULTILEVEL_GALLERY.find((g) => g.id === input.galleryId) ??
              MULTILEVEL_GALLERY[0],
          ),
          0,
          Object.fromEntries(Object.entries(input.overrides ?? {}).map(([k, v]) => [Number(k), v])),
        ),
      })),
    parseAbstractNum: protectedProcedure
      .input(z.object({ xml: z.string().max(200000) }))
      .mutation(({ input }) => parseAbstractNumXml(input.xml)),
  }),
  tools: protectedProcedure.query(() => toolVersions()),

  state: t.router({
    get: protectedProcedure
      .input(z.object({ fileKey: fileKeyInput }))
      .query(async ({ ctx, input }) => {
        const db = requireDb();
        const [row] = await db
          .select()
          .from(documentStates)
          .where(
            and(
              eq(documentStates.userId, ctx.session.user.id),
              eq(documentStates.fileKey, input.fileKey),
            ),
          )
          .limit(1);
        return row ? rowToState(row) : null;
      }),
    save: protectedProcedure
      .input(
        z.object({
          fileKey: fileKeyInput,
          state: stateInput,
          baseUpdatedAt: z.string().max(64).optional(),
          /** Named snapshot label (§10); forces a doc_versions row. */
          versionName: z.string().trim().min(1).max(255).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        if (JSON.stringify(input.state).length > MAX_STATE_BYTES) {
          throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Document state too large' });
        }
        const db = requireDb();
        if (input.baseUpdatedAt) {
          const [row] = await db
            .select({ updatedAt: documentStates.updatedAt })
            .from(documentStates)
            .where(
              and(
                eq(documentStates.userId, ctx.session.user.id),
                eq(documentStates.fileKey, input.fileKey),
              ),
            )
            .limit(1);
          assertWriteBaseCurrent(input.baseUpdatedAt, row?.updatedAt);
        }
        const updatedAt = new Date();
        // Dual-write (row 27): stamp the personal workspace and append
        // history (row 25) in the same transaction as the state save.
        const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
        const snapshotPolicy = await docSnapshotPolicyForUser(db, ctx.session.user.id);
        const values = {
          userId: ctx.session.user.id,
          workspaceId,
          fileKey: input.fileKey,
          title: input.state.title,
          mode: input.state.mode,
          content: input.state.doc ?? null,
          sourceText: input.state.source,
          settings: {
            pageSetup: input.state.pageSetup,
            comments: input.state.comments,
            styles: normalizeCustomStyles(input.state.styles),
            styleSets: normalizeStyleSets(input.state.styleSets),
            activeStyleSetId: input.state.activeStyleSetId ?? null,
          },
          updatedAt,
        };
        await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(documentStates)
            .values(values)
            .onConflictDoUpdate({
              target: [documentStates.userId, documentStates.fileKey],
              set: {
                workspaceId,
                title: values.title,
                mode: values.mode,
                content: values.content,
                sourceText: values.sourceText,
                settings: values.settings,
                updatedAt,
              },
            })
            .returning({ id: documentStates.id });
          if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
          const nodeId = await syncNodeIdentity(tx as never, {
            ownerId: ctx.session.user.id,
            workspaceId,
            kind: 'document',
            sourceId: row.id,
            name: values.title || 'Untitled document',
          });
          await tx.update(documentStates).set({ nodeId }).where(eq(documentStates.id, row.id));
          const subtype = await syncDocumentSubtype(tx, {
            nodeId,
            workspaceId,
            documentStateId: row.id,
            mode: values.mode,
            content: values.content,
            sourceText: values.sourceText,
            comments: input.state.comments,
            authorId: ctx.session.user.id,
            now: updatedAt,
          });
          await replaceSearchChunks(tx, {
            userId: ctx.session.user.id,
            nodeId,
            workspaceId,
            title: values.title || 'Untitled document',
            body: subtype.plaintext,
          });
          await appendDocUpdate(tx, {
            nodeId,
            workspaceId,
            actorId: ctx.session.user.id,
            payload: JSON.stringify({
              title: values.title,
              mode: values.mode,
              content: values.content,
              sourceText: values.sourceText,
              settings: values.settings,
            }),
            name: input.versionName,
            now: updatedAt,
            coalesceMs: snapshotPolicy.docUpdateCoalesceMs,
          });
          // §22 compaction: thresholds are the account's settings;
          // below them this is a counted no-op in the same tx.
          await compactDocNode(tx, {
            nodeId,
            workspaceId,
            actorId: ctx.session.user.id,
            policy: snapshotPolicy,
            now: updatedAt,
          });
        });
        return { updatedAt: updatedAt.toISOString() };
      }),
    delete: protectedProcedure
      .input(z.object({ fileKey: fileKeyInput }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const [row] = await db
          .select({ id: documentStates.id, title: documentStates.title })
          .from(documentStates)
          .where(
            and(
              eq(documentStates.userId, ctx.session.user.id),
              eq(documentStates.fileKey, input.fileKey),
            ),
          )
          .limit(1);
        if (!row) return { deleted: false, trashed: false };
        // Delete = trash (database.md §11); purge hard-deletes.
        await trashNodeIdentity(db, {
          ownerId: ctx.session.user.id,
          kind: 'document',
          sourceId: row.id,
          name: row.title || 'Untitled document',
        });
        return { deleted: true, trashed: true };
      }),
    // Keyset page (§22): (updated_at, id) desc, trashed
    // identity rows anti-joined in SQL before paging (the
    // old limit-100-then-filter could return short pages),
    // { items, nextCursor }; default page stays 100.
    list: protectedProcedure.input(creatorListInput).query(async ({ ctx, input }) => {
      const db = requireDb();
      const limit = input?.limit ?? 100;
      const rows = await db
        .select({
          id: documentStates.id,
          fileKey: documentStates.fileKey,
          title: documentStates.title,
          mode: documentStates.mode,
          updatedAt: documentStates.updatedAt,
        })
        .from(documentStates)
        .where(
          creatorListWhere({
            userId: documentStates.userId,
            updatedAt: documentStates.updatedAt,
            id: documentStates.id,
            ownerId: ctx.session.user.id,
            kind: 'document',
            cursor: decodeCreatorCursor(input?.cursor),
          }),
        )
        .orderBy(desc(documentStates.updatedAt), desc(documentStates.id))
        .limit(limit + 1);
      const page = creatorKeysetPage(rows, limit);
      return {
        items: page.items.map((row) => ({
          fileKey: row.fileKey,
          title: row.title,
          mode: row.mode as z.infer<typeof stateInput>['mode'],
          updatedAt: row.updatedAt.toISOString(),
        })),
        nextCursor: page.nextCursor,
      };
    }),
  }),

  convert: protectedProcedure
    .input(
      z.object({
        from: z.enum(PANDOC_FORMATS),
        to: z.enum([...PANDOC_FORMATS, 'pdf']),
        input: z.string().max(MAX_UPLOAD_BASE64),
        inputBase64: z.boolean().default(false),
        standalone: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const bytes = input.inputBase64
        ? Buffer.from(input.input, 'base64')
        : Buffer.from(input.input, 'utf8');
      try {
        if (input.to === 'pdf') {
          const { pdf } = await convertToPdf(input.from, bytes);
          return {
            unavailable: null,
            format: 'pdf' as const,
            text: null,
            dataBase64: pdf.toString('base64'),
            bytes: pdf.length,
          };
        }
        const output = await pandocConvert({
          from: input.from,
          to: input.to,
          input: bytes,
          standalone: input.standalone,
        });
        return isBinaryPandocFormat(input.to)
          ? {
              unavailable: null,
              format: input.to,
              text: null,
              dataBase64: output.toString('base64'),
              bytes: output.length,
            }
          : {
              unavailable: null,
              format: input.to,
              text: output.toString('utf8'),
              dataBase64: null,
              bytes: output.length,
            };
      } catch (error) {
        const unavailable = missingToolMessage(error);
        if (unavailable) {
          return {
            unavailable,
            format: input.to,
            text: null,
            dataBase64: null,
            bytes: 0,
          };
        }
        throw toolError(error);
      }
    }),

  compileTypst: protectedProcedure
    .input(z.object({ source: z.string().max(2_000_000), pageSetup: pageSetupInput.optional() }))
    .mutation(async ({ input }) => {
      try {
        const source = input.pageSetup
          ? withTypstPreamble(input.source, input.pageSetup)
          : input.source;
        const { pdf, warnings } = await typstCompile(source);
        return {
          unavailable: null,
          dataBase64: pdf.toString('base64'),
          bytes: pdf.length,
          warnings,
        };
      } catch (error) {
        // Live preview recompiles on edit: a missing typst binary is
        // typed unavailable here too, not a 412 per keystroke pause.
        const unavailable = missingToolMessage(error);
        if (unavailable) {
          return { unavailable, dataBase64: null, bytes: 0, warnings: '' };
        }
        throw toolError(error);
      }
    }),

  readFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        const ext = assertDocumentPath(input.path);
        const { rel, bytes } = await remoteReadBytes(host, input.path, MAX_FILE_BYTES);
        return BINARY_EXTENSIONS.has(ext)
          ? { path: rel, text: null, dataBase64: bytes.toString('base64'), bytes: bytes.length }
          : { path: rel, text: bytes.toString('utf8'), dataBase64: null, bytes: bytes.length };
      }
      const { abs, rel } = resolveWorkspacePath(input.path);
      const ext = assertDocumentPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      let bytes: Buffer;
      try {
        const info = await stat(abs);
        if (info.isDirectory()) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${rel}` });
        }
        if (info.size > MAX_FILE_BYTES) {
          throw new TRPCError({
            code: 'PAYLOAD_TOO_LARGE',
            message: `File larger than 64 MB: ${rel}`,
          });
        }
        bytes = await readFile(abs);
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        const code = (error as NodeJS.ErrnoException)?.code;
        throw new TRPCError({
          code: code === 'ENOENT' ? 'NOT_FOUND' : 'INTERNAL_SERVER_ERROR',
          message: code === 'ENOENT' ? `Not found: ${rel}` : `Could not read ${rel}`,
        });
      }
      return BINARY_EXTENSIONS.has(ext)
        ? { path: rel, text: null, dataBase64: bytes.toString('base64'), bytes: bytes.length }
        : { path: rel, text: bytes.toString('utf8'), dataBase64: null, bytes: bytes.length };
    }),

  writeFile: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        text: z.string().max(2_000_000).optional(),
        dataBase64: z.string().max(MAX_UPLOAD_BASE64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        assertDocumentPath(input.path);
        const bytes =
          input.dataBase64 !== undefined
            ? Buffer.from(input.dataBase64, 'base64')
            : Buffer.from(input.text ?? '', 'utf8');
        if (bytes.length > MAX_FILE_BYTES)
          throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'File too large' });
        const written = await remoteWriteBytes(host, input.path, bytes);
        return { path: written.rel, bytes: written.bytes };
      }
      const { abs, rel } = resolveWorkspacePath(input.path);
      assertDocumentPath(rel);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const bytes =
        input.dataBase64 !== undefined
          ? Buffer.from(input.dataBase64, 'base64')
          : Buffer.from(input.text ?? '', 'utf8');
      if (bytes.length > MAX_FILE_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'File too large' });
      }
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, bytes);
      return { path: rel, bytes: bytes.length };
    }),

  /** Store an uploaded document under uploads/ (never overwrites). */
  upload: hostProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        dataBase64: z.string().min(1).max(MAX_UPLOAD_BASE64),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const base = path
        .basename(input.name)
        .replace(/[^\w.\- ]+/g, '_')
        .replace(/^\.+/, '');
      const ext = extensionOf(base);
      if (!DOCUMENT_EXTENSIONS.has(ext)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: `Unsupported document type: ${base}` });
      }
      const bytes = Buffer.from(input.dataBase64, 'base64');
      if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Upload too large' });
      }
      const host = await effectiveHost(ctx.session.user.id);
      if (host.kind === 'ssh') {
        const stem = base.slice(0, base.length - ext.length - 1) || 'document';
        for (let attempt = 0; attempt < 1000; attempt += 1) {
          const candidate = attempt === 0 ? base : `${stem}-${attempt}.${ext}`;
          const rel = `uploads/${candidate}`;
          if (await remoteExists(host, rel)) continue;
          const written = await remoteWriteBytes(host, rel, bytes, true);
          return { path: written.rel, bytes: written.bytes };
        }
        throw new TRPCError({ code: 'CONFLICT', message: 'Could not find a free upload name' });
      }
      const dir = resolveWorkspacePath('uploads');
      await assertWorkspacePathAllowed(dir.abs, { forbidInternalDirs: true });
      await mkdir(dir.abs, { recursive: true });
      const stem = base.slice(0, base.length - ext.length - 1) || 'document';
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        const candidate = attempt === 0 ? base : `${stem}-${attempt}.${ext}`;
        const { abs, rel } = resolveWorkspacePath(`uploads/${candidate}`);
        try {
          await writeFile(abs, bytes, { flag: 'wx' });
          return { path: rel, bytes: bytes.length };
        } catch (error) {
          if ((error as NodeJS.ErrnoException)?.code === 'EEXIST') continue;
          throw error;
        }
      }
      throw new TRPCError({ code: 'CONFLICT', message: 'Could not find a free upload name' });
    }),
  /** Sections, Headers & Footers (.agents/requirements/document-sections.md); pure. */
  sections: sectionsProcedures,
  /** Printing §18 (.agents/requirements/document-printing.md); auto-MCP. */
  printing: printingProcedures,
  /** References §7 (.agents/requirements/document-references.md). */
  references: referencesProcedures,
  /** Design tab themes/background (.agents/requirements/document-design.md). */
  design: designProcedures,
  /** Snapshot compaction status/load/compact (database.md §22); auto-MCP. */
  snapshot: documentSnapshotProcedures,
};
