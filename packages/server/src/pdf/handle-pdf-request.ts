import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { getAuth } from '../get-auth';
import { fetchRemotePdf } from './fetch-remote-pdf';
import { pdfResponse } from './pdf-response';
import { readWorkspacePdf } from './read-workspace-pdf';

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
  const session = await getAuth().api.getSession({ headers: request.headers });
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
