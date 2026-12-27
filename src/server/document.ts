import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { documentStates } from '../db/document-schema';
import {
  convertToPdf,
  DocumentToolError,
  isBinaryPandocFormat,
  PANDOC_FORMATS,
  pandocConvert,
  toolVersions,
  typstCompile,
} from './document-tools';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Document panel backend (replaces/merges the PDF tab; pdf annotations
 * stay in src/server/pdf.ts).
 *
 * - `state.*`: per-user document state CRUD (mode, Tiptap JSON, source
 *   text, page setup + comments) — autosave target alongside the
 *   workspace file.
 * - `convert`: pandoc conversion between markdown/html/latex/typst/
 *   docx/odt/plain, plus `to: 'pdf'` (pandoc -> typst -> typst compile).
 * - `compileTypst`: Typst source -> PDF bytes (live preview + export).
 * - `readFile` / `writeFile` / `upload`: workspace document files of any
 *   supported type (text inline, binary base64).
 *
 * PDF page operations (merge/split/form/redact) are deliberately
 * client-side with pdf-lib (src/lib/document-pdf.ts): the bytes are
 * already in the panel and no upload round-trip is needed.
 *
 * Path safety mirrors src/server/pdf.ts / files.ts (helpers are private
 * there): reject absolute paths, `..` escapes, `.env*`, `.git`,
 * `.postgres-data`, and symlinks resolving outside the project root.
 * All procedures require a session.
 */

const ROOT = process.cwd();
const MAX_FILE_BYTES = 64 * 1024 * 1024;
const MAX_UPLOAD_BASE64 = 48 * 1024 * 1024; // ~36 MB decoded
const MAX_STATE_BYTES = 4 * 1024 * 1024;

const DOCUMENT_EXTENSIONS = new Set([
  'docx',
  'md',
  'markdown',
  'typ',
  'tex',
  'pdf',
  'html',
  'htm',
  'txt',
  'odt',
]);
const BINARY_EXTENSIONS = new Set(['docx', 'odt', 'pdf']);

let rootRealPath: Promise<string> | undefined;
function getRootRealPath(): Promise<string> {
  rootRealPath ??= realpath(ROOT).catch(() => ROOT);
  return rootRealPath;
}

function resolveSafePath(input: string): { abs: string; rel: string } {
  if (input.includes('\0') || path.isAbsolute(input) || /^[a-zA-Z]:[\\/]/.test(input)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid path' });
  }
  const abs = path.resolve(ROOT, input);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Path escapes the project root' });
  }
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  const base = path.posix.basename(rel);
  if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Environment files are not accessible' });
  }
  const segments = rel.split('/');
  if (segments.includes('.git') || segments.includes('.postgres-data')) {
    throw new TRPCError({ code: 'FORBIDDEN', message: `Refusing to access ${rel}` });
  }
  return { abs, rel };
}

async function assertRealPathInside(abs: string): Promise<void> {
  const root = await getRootRealPath();
  let current = abs;
  for (;;) {
    try {
      const real = await realpath(current);
      if (real !== root && !real.startsWith(root + path.sep)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Path resolves outside the project root',
        });
      }
      return;
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      const parent = path.dirname(current);
      if (parent === current) return;
      current = parent;
    }
  }
}

function extensionOf(rel: string): string {
  const base = path.posix.basename(rel);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

function assertDocumentPath(rel: string): string {
  const ext = extensionOf(rel);
  if (!DOCUMENT_EXTENSIONS.has(ext)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Not a document file: ${rel}` });
  }
  return ext;
}

function toolError(error: unknown): TRPCError {
  if (error instanceof DocumentToolError) {
    return new TRPCError({
      code:
        error.code === 'missing'
          ? 'PRECONDITION_FAILED'
          : error.code === 'too-large'
            ? 'PAYLOAD_TOO_LARGE'
            : error.code === 'timeout'
              ? 'TIMEOUT'
              : 'BAD_REQUEST',
      message: error.message,
    });
  }
  return new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message: error instanceof Error ? error.message : 'Conversion failed',
  });
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const pageSetupInput = z.object({
  paper: z.enum(['a4', 'us-letter', 'a5', 'a3']),
  marginCm: z.number().min(0).max(10),
  fontFamily: z.string().max(100),
  fontSizePt: z.number().min(6).max(36),
  header: z.string().max(500),
  footer: z.string().max(500),
  pageNumbers: z.boolean(),
});

const commentInput = z.object({
  id: z.string().max(64),
  quote: z.string().max(2000),
  text: z.string().max(10_000),
  author: z.string().max(200),
  createdAt: z.string().max(64),
  resolved: z.boolean(),
});

const stateInput = z.object({
  mode: z.enum(['wysiwyg', 'typst', 'latex', 'markdown', 'pdf']),
  doc: z.unknown().nullable(),
  source: z.string().max(2_000_000).nullable(),
  pageSetup: pageSetupInput,
  comments: z.array(commentInput).max(1000),
  title: z.string().max(500),
  updatedAt: z.string().max(64),
});

function rowToState(row: typeof documentStates.$inferSelect) {
  const settings = (row.settings ?? {}) as {
    pageSetup?: z.infer<typeof pageSetupInput>;
    comments?: z.infer<typeof commentInput>[];
  };
  return {
    mode: row.mode as z.infer<typeof stateInput>['mode'],
    doc: row.content ?? null,
    source: row.sourceText,
    pageSetup: settings.pageSetup ?? {
      paper: 'a4' as const,
      marginCm: 2.5,
      fontFamily: 'DejaVu Serif',
      fontSizePt: 11,
      header: '',
      footer: '',
      pageNumbers: true,
    },
    comments: settings.comments ?? [],
    title: row.title,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const fileKeyInput = z.string().min(1).max(512);

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export const documentRouter = t.router({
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
      .input(z.object({ fileKey: fileKeyInput, state: stateInput }))
      .mutation(async ({ ctx, input }) => {
        if (JSON.stringify(input.state).length > MAX_STATE_BYTES) {
          throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Document state too large' });
        }
        const db = requireDb();
        const updatedAt = new Date();
        const values = {
          userId: ctx.session.user.id,
          fileKey: input.fileKey,
          title: input.state.title,
          mode: input.state.mode,
          content: input.state.doc ?? null,
          sourceText: input.state.source,
          settings: { pageSetup: input.state.pageSetup, comments: input.state.comments },
          updatedAt,
        };
        await db
          .insert(documentStates)
          .values(values)
          .onConflictDoUpdate({
            target: [documentStates.userId, documentStates.fileKey],
            set: {
              title: values.title,
              mode: values.mode,
              content: values.content,
              sourceText: values.sourceText,
              settings: values.settings,
              updatedAt,
            },
          });
        return { updatedAt: updatedAt.toISOString() };
      }),
    delete: protectedProcedure
      .input(z.object({ fileKey: fileKeyInput }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const deleted = await db
          .delete(documentStates)
          .where(
            and(
              eq(documentStates.userId, ctx.session.user.id),
              eq(documentStates.fileKey, input.fileKey),
            ),
          )
          .returning({ id: documentStates.id });
        return { deleted: deleted.length > 0 };
      }),
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const rows = await db
        .select({
          fileKey: documentStates.fileKey,
          title: documentStates.title,
          mode: documentStates.mode,
          updatedAt: documentStates.updatedAt,
        })
        .from(documentStates)
        .where(eq(documentStates.userId, ctx.session.user.id))
        .orderBy(desc(documentStates.updatedAt))
        .limit(100);
      return rows.map((row) => ({
        fileKey: row.fileKey,
        title: row.title,
        mode: row.mode as z.infer<typeof stateInput>['mode'],
        updatedAt: row.updatedAt.toISOString(),
      }));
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
            format: 'pdf' as const,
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
          ? { format: input.to, dataBase64: output.toString('base64'), bytes: output.length }
          : { format: input.to, text: output.toString('utf8'), bytes: output.length };
      } catch (error) {
        throw toolError(error);
      }
    }),

  compileTypst: protectedProcedure
    .input(z.object({ source: z.string().max(2_000_000) }))
    .mutation(async ({ input }) => {
      try {
        const { pdf, warnings } = await typstCompile(input.source);
        return { dataBase64: pdf.toString('base64'), bytes: pdf.length, warnings };
      } catch (error) {
        throw toolError(error);
      }
    }),

  readFile: protectedProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const { abs, rel } = resolveSafePath(input.path);
      const ext = assertDocumentPath(rel);
      await assertRealPathInside(abs);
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

  writeFile: protectedProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        text: z.string().max(2_000_000).optional(),
        dataBase64: z.string().max(MAX_UPLOAD_BASE64).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs, rel } = resolveSafePath(input.path);
      assertDocumentPath(rel);
      await assertRealPathInside(abs);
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
  upload: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        dataBase64: z.string().min(1).max(MAX_UPLOAD_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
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
      const dir = resolveSafePath('uploads');
      await assertRealPathInside(dir.abs);
      await mkdir(dir.abs, { recursive: true });
      const stem = base.slice(0, base.length - ext.length - 1) || 'document';
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        const candidate = attempt === 0 ? base : `${stem}-${attempt}.${ext}`;
        const { abs, rel } = resolveSafePath(`uploads/${candidate}`);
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
});
