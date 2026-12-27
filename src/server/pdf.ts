import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { pdfAnnotations } from '../db/pdf-schema';
import { auth } from './auth';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * PDF panel backend.
 *
 * - `pdfRouter` (tRPC): owner-scoped annotations CRUD, workspace PDF read
 *   (base64 fallback), and upload-to-`uploads/`.
 * - `handlePdfRequest` (plain fetch handler for `src/server/index.ts`):
 *   `GET /api/pdf/file?path=<project-relative>` streams a workspace PDF
 *   with Range support (pdf.js range requests), and
 *   `GET /api/pdf/proxy?url=<http(s) URL>` proxies a remote PDF so the
 *   browser panel handoff is not blocked by CORS. Both require a session.
 *   The client tries these first and falls back to tRPC/direct fetch when
 *   the routes are not wired yet.
 *
 * Path safety mirrors `src/server/files.ts` (that module's helpers are
 * private): reject absolute paths, `..` escapes, `.env*`, and symlinks
 * resolving outside the project root.
 */

const ROOT = process.cwd();
const MAX_PDF_BYTES = 64 * 1024 * 1024;
const MAX_UPLOAD_BASE64 = 48 * 1024 * 1024; // ~36 MB decoded

let rootRealPath: Promise<string> | undefined;
function getRootRealPath(): Promise<string> {
  rootRealPath ??= realpath(ROOT).catch(() => ROOT);
  return rootRealPath;
}

interface SafePath {
  abs: string;
  rel: string;
}

function resolveSafePath(input: string): SafePath {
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

function assertPdfMagic(bytes: Uint8Array): void {
  // "%PDF-" — allow a small leading-junk window like pdf.js does.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a PDF file' });
  }
}

async function readWorkspacePdf(input: string): Promise<{ rel: string; bytes: Buffer }> {
  const { abs, rel } = resolveSafePath(input);
  if (!rel.toLowerCase().endsWith('.pdf')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Not a PDF: ${rel}` });
  }
  await assertRealPathInside(abs);
  let bytes: Buffer;
  try {
    const info = await stat(abs);
    if (info.isDirectory()) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: `Is a directory: ${rel}` });
    }
    if (info.size > MAX_PDF_BYTES) {
      throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: `PDF larger than 64 MB: ${rel}` });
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
  assertPdfMagic(bytes);
  return { rel, bytes };
}

/** Block loopback / link-local / cloud-metadata targets for the proxy.
 * LAN and tailnet hosts stay reachable (the point of the handoff), but the
 * API server itself and metadata endpoints never are. */
function assertProxyableUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid URL' });
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only http(s) URLs can be proxied' });
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const blocked =
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    host === '0.0.0.0' ||
    /^127\./.test(host) ||
    /^169\.254\./.test(host) ||
    host === 'metadata.google.internal';
  if (blocked) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Refusing to proxy a local address' });
  }
  return url;
}

async function fetchRemotePdf(raw: string): Promise<Buffer> {
  const url = assertProxyableUrl(raw);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { accept: 'application/pdf,*/*', 'user-agent': 'Dockflow' },
      redirect: 'follow',
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Could not fetch PDF: ${error instanceof Error ? error.message : 'network error'}`,
    });
  }
  if (!response.ok) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Remote server returned ${response.status}`,
    });
  }
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > MAX_PDF_BYTES) {
    throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Remote PDF larger than 64 MB' });
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_PDF_BYTES) {
    throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Remote PDF larger than 64 MB' });
  }
  assertPdfMagic(bytes);
  return bytes;
}

// ---------------------------------------------------------------------------
// Annotations
// ---------------------------------------------------------------------------

const rectInput = z.object({
  x: z.number().min(-0.1).max(1.1),
  y: z.number().min(-0.1).max(1.1),
  w: z.number().min(0).max(1.1),
  h: z.number().min(0).max(1.1),
});

const annotationInput = z.object({
  fileKey: z.string().min(1).max(512),
  page: z.number().int().min(1).max(100_000),
  type: z.enum(['highlight', 'note']),
  rects: z.array(rectInput).min(1).max(200),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  color: z.string().min(1).max(32).default('yellow'),
  text: z.string().max(10_000).default(''),
});

function toClient(row: typeof pdfAnnotations.$inferSelect) {
  return {
    id: row.id,
    fileKey: row.fileKey,
    page: row.page,
    type: row.type as 'highlight' | 'note',
    rects: row.rects as Array<{ x: number; y: number; w: number; h: number }>,
    rotation: row.rotation,
    color: row.color,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const pdfRouter = t.router({
  annotations: t.router({
    list: protectedProcedure
      .input(z.object({ fileKey: z.string().min(1).max(512) }))
      .query(async ({ ctx, input }) => {
        const db = requireDb();
        const rows = await db
          .select()
          .from(pdfAnnotations)
          .where(
            and(
              eq(pdfAnnotations.userId, ctx.session.user.id),
              eq(pdfAnnotations.fileKey, input.fileKey),
            ),
          )
          .orderBy(asc(pdfAnnotations.page), asc(pdfAnnotations.createdAt));
        return rows.map(toClient);
      }),
    create: protectedProcedure.input(annotationInput).mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(pdfAnnotations)
        .values({ userId: ctx.session.user.id, ...input })
        .returning();
      return toClient(row);
    }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number().int(),
          color: z.string().min(1).max(32).optional(),
          text: z.string().max(10_000).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const [row] = await db
          .update(pdfAnnotations)
          .set({
            ...(input.color !== undefined ? { color: input.color } : {}),
            ...(input.text !== undefined ? { text: input.text } : {}),
            updatedAt: new Date(),
          })
          .where(
            and(eq(pdfAnnotations.id, input.id), eq(pdfAnnotations.userId, ctx.session.user.id)),
          )
          .returning();
        if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Annotation not found' });
        return toClient(row);
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const deleted = await db
          .delete(pdfAnnotations)
          .where(
            and(eq(pdfAnnotations.id, input.id), eq(pdfAnnotations.userId, ctx.session.user.id)),
          )
          .returning({ id: pdfAnnotations.id });
        if (deleted.length === 0) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Annotation not found' });
        }
        return { deleted: true };
      }),
  }),

  /** Base64 fallback for reading a workspace PDF when /api/pdf/file is
   * not wired in server/index.ts yet. Prefer the streaming route. */
  readFile: protectedProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const { rel, bytes } = await readWorkspacePdf(input.path);
      return { path: rel, dataBase64: bytes.toString('base64'), bytes: bytes.length };
    }),

  /** Store an uploaded PDF under uploads/ (name sanitised, never overwrites). */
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
      const fileName = base.toLowerCase().endsWith('.pdf') ? base : `${base || 'document'}.pdf`;
      const bytes = Buffer.from(input.dataBase64, 'base64');
      if (bytes.length === 0 || bytes.length > MAX_PDF_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Upload too large' });
      }
      assertPdfMagic(bytes);
      const dir = resolveSafePath('uploads');
      await assertRealPathInside(dir.abs);
      await mkdir(dir.abs, { recursive: true });
      // Never overwrite: doc.pdf -> doc-1.pdf -> doc-2.pdf …
      const stem = fileName.slice(0, -4);
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        const candidate = attempt === 0 ? fileName : `${stem}-${attempt}.pdf`;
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

// ---------------------------------------------------------------------------
// Streaming routes for server/index.ts
// ---------------------------------------------------------------------------

function pdfResponse(bytes: Buffer, request: Request, filename: string): Response {
  const headers: Record<string, string> = {
    'content-type': 'application/pdf',
    'accept-ranges': 'bytes',
    'content-disposition': `inline; filename="${filename.replace(/"/g, '')}"`,
    'cache-control': 'private, no-cache',
  };
  const range = request.headers.get('range');
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (match && (match[1] || match[2])) {
    let start = match[1] ? Number(match[1]) : Math.max(0, bytes.length - Number(match[2]));
    let end = match[1] && match[2] ? Number(match[2]) : bytes.length - 1;
    if (start >= bytes.length) {
      return new Response(null, {
        status: 416,
        headers: { 'content-range': `bytes */${bytes.length}` },
      });
    }
    end = Math.min(end, bytes.length - 1);
    start = Math.max(0, start);
    const slice = bytes.subarray(start, end + 1);
    return new Response(new Uint8Array(slice), {
      status: 206,
      headers: {
        ...headers,
        'content-range': `bytes ${start}-${end}/${bytes.length}`,
        'content-length': String(slice.length),
      },
    });
  }
  return new Response(new Uint8Array(bytes), {
    headers: { ...headers, 'content-length': String(bytes.length) },
  });
}

/**
 * Handle `GET /api/pdf/file?path=…` and `GET /api/pdf/proxy?url=…`.
 * Returns null for other paths so index.ts can fall through.
 * Wire-up (see /tmp/pdf-integration.md):
 *   if (url.pathname.startsWith('/api/pdf/')) {
 *     const res = await handlePdfRequest(request);
 *     if (res) return res;
 *   }
 */
export async function handlePdfRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== '/api/pdf/file' && url.pathname !== '/api/pdf/proxy') return null;
  if (request.method !== 'GET')
    return Response.json({ error: 'method not allowed' }, { status: 405 });
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  try {
    if (url.pathname === '/api/pdf/file') {
      const input = url.searchParams.get('path');
      if (!input) return Response.json({ error: 'path required' }, { status: 400 });
      const { rel, bytes } = await readWorkspacePdf(input);
      return pdfResponse(bytes, request, path.posix.basename(rel));
    }
    const target = url.searchParams.get('url');
    if (!target) return Response.json({ error: 'url required' }, { status: 400 });
    const bytes = await fetchRemotePdf(target);
    let filename = 'document.pdf';
    try {
      const base = path.posix.basename(new URL(target).pathname);
      if (base.toLowerCase().endsWith('.pdf')) filename = decodeURIComponent(base);
    } catch {
      // keep default
    }
    return pdfResponse(bytes, request, filename);
  } catch (error) {
    if (error instanceof TRPCError) {
      const status =
        error.code === 'NOT_FOUND'
          ? 404
          : error.code === 'FORBIDDEN' || error.code === 'UNAUTHORIZED'
            ? 403
            : error.code === 'PAYLOAD_TOO_LARGE'
              ? 413
              : error.code === 'BAD_GATEWAY'
                ? 502
                : 400;
      return Response.json({ error: error.message }, { status });
    }
    return Response.json({ error: 'internal error' }, { status: 500 });
  }
}
