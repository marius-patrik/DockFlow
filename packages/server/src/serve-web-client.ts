import { existsSync } from 'node:fs';
import path from 'node:path';

/**
 * Serve the built web client (dist/) same-origin from the API server
 * so a standalone server release works end to end: the client calls
 * relative /api/... (.agents/notes/requirements/release-assets.md). Returns null when
 * dist/ is absent (dev: Rsbuild serves the client and proxies /api),
 * for non-GET requests, and for /api paths. SPA fallback serves
 * index.html for extensionless paths; asset-looking paths 404.
 */
export function serveWebClient(
  request: Request,
  root: string,
  clientDist = 'dist',
): Response | null {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') return null;

  const distDir = path.resolve(root, clientDist);
  const indexFile = path.join(distDir, 'index.html');
  if (!existsSync(indexFile)) return null;

  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  const candidate = path.resolve(distDir, `.${pathname}`);
  const insideDist = candidate === distDir || candidate.startsWith(`${distDir}${path.sep}`);
  if (insideDist && candidate !== distDir && existsSync(candidate)) {
    return new Response(Bun.file(candidate));
  }
  // Asset-looking paths (with an extension) that miss are real 404s;
  // extensionless paths are client routes.
  if (path.extname(pathname)) return new Response('Not found', { status: 404 });
  return new Response(Bun.file(indexFile), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}
