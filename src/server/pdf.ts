import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { pdfAnnotations } from '../db/pdf-schema';
import { auth } from './auth';
import { decodeBase64WithCap } from './decode-base64-with-cap';
import { fetchUpstream } from './fetch-upstream';
import { hostProcedure, protectedProcedure, requireDb, t } from './procedure';
import { PayloadTooLargeError } from './read-body-with-cap';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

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
 * Path safety is the shared workspace-path guard: requested and
 * symlink-resolved targets are both checked.
 */

const MAX_PDF_BYTES = 64 * 1024 * 1024;
const MAX_UPLOAD_BASE64 = 48 * 1024 * 1024; // ~36 MB decoded

function assertPdfMagic(bytes: Uint8Array): void {
  // "%PDF-" — allow a small leading-junk window like pdf.js does.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a PDF file' });
  }
}

async function readWorkspacePdf(input: string): Promise<{ rel: string; bytes: Buffer }> {
  const { abs, rel } = resolveWorkspacePath(input);
  if (!rel.toLowerCase().endsWith('.pdf')) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Not a PDF: ${rel}` });
  }
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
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

/**
 * Fetch a remote PDF with per-hop SSRF validation: redirects are
 * followed manually and every hop passes the shared upstream guard
 * (DNS-resolved addresses checked; loopback/link-local/metadata always
 * blocked, LAN/tailnet allowed — the point of the handoff).
 * Audit 2026-12-27, security #4.
 */
export async function fetchRemotePdf(raw: string): Promise<Buffer> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid URL' });
  }
  if (url.username || url.password) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'URLs with embedded credentials cannot be proxied',
    });
  }
  let result: Awaited<ReturnType<typeof fetchUpstream>>;
  try {
    // Shared fetcher: per-hop SSRF validation (LAN/tailnet allowed,
    // loopback/link-local/metadata always blocked), credentials never
    // forwarded cross-origin, body read with a streaming cap.
    result = await fetchUpstream(url.href, {
      headers: [
        ['accept', 'application/pdf,*/*'],
        ['user-agent', 'Dockflow'],
      ],
      policy: { allowPrivateNetwork: true },
      maxBytes: MAX_PDF_BYTES,
      maxRedirects: 5,
      timeoutMs: 30_000,
    });
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Remote PDF larger than 64 MB' });
    }
    const message = error instanceof Error ? error.message : 'network error';
    const blocked = /Blocked|disabled|metadata/i.test(message);
    throw new TRPCError({
      code: blocked ? 'FORBIDDEN' : 'BAD_GATEWAY',
      message: blocked ? message : `Could not fetch PDF: ${message}`,
    });
  }
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Remote server returned ${result.status}`,
    });
  }
  const bytes = Buffer.from(result.body);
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
  readFile: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .query(async ({ input }) => {
      const { rel, bytes } = await readWorkspacePdf(input.path);
      return { path: rel, dataBase64: bytes.toString('base64'), bytes: bytes.length };
    }),

  /** Store an uploaded PDF under uploads/ (name sanitised, never overwrites). */
  upload: hostProcedure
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
      let bytes: Buffer;
      try {
        bytes = decodeBase64WithCap(input.dataBase64, MAX_PDF_BYTES);
      } catch {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Upload too large' });
      }
      if (bytes.length === 0) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Upload too large' });
      }
      assertPdfMagic(bytes);
      const dir = resolveWorkspacePath('uploads');
      await assertWorkspacePathAllowed(dir.abs, { forbidInternalDirs: true });
      await mkdir(dir.abs, { recursive: true });
      // Never overwrite: doc.pdf -> doc-1.pdf -> doc-2.pdf …
      const stem = fileName.slice(0, -4);
      for (let attempt = 0; attempt < 1000; attempt += 1) {
        const candidate = attempt === 0 ? fileName : `${stem}-${attempt}.pdf`;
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
