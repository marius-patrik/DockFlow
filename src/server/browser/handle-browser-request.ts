import path from 'node:path';
import type { Session } from '../auth';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { PayloadTooLargeError, readBodyWithCap } from '../read-body-with-cap';
import { ASSET_FILES } from './browser-assets';
import type { BrowserSocketData } from './browser-socket-data';
import { fetchErrorStatus } from './fetch-error-status';
import { frameFetchResult } from './frame-fetch-result';
import { MAX_FETCH_BODY_BYTES, upstreamFetch } from './upstream-fetch';
import { WORKSPACE_ROOT } from './workspace-root';

export interface BrowserRequestContext {
  session: Session | null;
  /** Bun server upgrade; returns true when the upgrade succeeded. */
  upgrade: (data: BrowserSocketData) => boolean;
}

/**
 * Handle /api/browser/* HTTP + WS-upgrade requests. Returns null when the
 * path is not ours. Assets are public (open-source bundles, no secrets,
 * and the SW/inject scripts must load before any auth round-trip);
 * everything else requires a session.
 */
export async function handleBrowserRequest(
  request: Request,
  ctx: BrowserRequestContext,
): Promise<Response | null | undefined> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/browser/')) return null;

  if (url.pathname.startsWith('/api/browser/assets/')) {
    const name = url.pathname.slice('/api/browser/assets/'.length);
    const asset = ASSET_FILES[name];
    if (!asset) return Response.json({ error: 'unknown asset' }, { status: 404 });
    const file = Bun.file(path.join(WORKSPACE_ROOT, asset.file));
    if (!(await file.exists())) {
      return Response.json({ error: `asset missing on disk: ${name}` }, { status: 404 });
    }
    return new Response(file, {
      headers: {
        'content-type': asset.type,
        'cache-control': 'public, max-age=86400',
        'cross-origin-resource-policy': 'same-origin',
      },
    });
  }

  if (!ctx.session) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  const userId = ctx.session.user.id;
  const adBlock = request.headers.get('x-dockflow-adblock') !== '0';
  const allowLocalNetwork = request.headers.get('x-dockflow-allow-local') === '1';

  if (url.pathname === '/api/browser/wisp/' || url.pathname === '/api/browser/wisp') {
    const upgraded = ctx.upgrade({
      kind: 'browser-wisp',
      userId,
      adBlock: url.searchParams.get('adblock') !== '0',
      allowLocalNetwork: url.searchParams.get('allowLocal') === '1',
    });
    return upgraded ? undefined : new Response('WebSocket upgrade failed', { status: 400 });
  }

  if (url.pathname === '/api/browser/ws') {
    const upgraded = ctx.upgrade({ kind: 'browser-ws', userId, adBlock, allowLocalNetwork });
    return upgraded ? undefined : new Response('WebSocket upgrade failed', { status: 400 });
  }

  if (url.pathname === '/api/browser/fetch' && request.method === 'POST') {
    let payload: {
      url?: string;
      method?: string | undefined;
      headers?: [string, string][] | undefined;
      bodyBase64?: string | null;
    };
    try {
      const bytes = await readBodyWithCap(request.body, 96 * 1024 * 1024);
      payload = JSON.parse(Buffer.from(bytes).toString('utf8')) as typeof payload;
    } catch (error) {
      return Response.json(
        {
          error: error instanceof PayloadTooLargeError ? 'payload too large' : 'invalid JSON body',
        },
        { status: error instanceof PayloadTooLargeError ? 413 : 400 },
      );
    }
    if (!payload.url) return Response.json({ error: 'url required' }, { status: 400 });
    try {
      const body = payload.bodyBase64
        ? (decodeBase64WithCap(payload.bodyBase64, MAX_FETCH_BODY_BYTES).buffer as ArrayBuffer)
        : null;
      const result = await upstreamFetch(payload.url, {
        method: payload.method,
        headers: payload.headers ?? [],
        body,
        adBlock,
        allowLocalNetwork,
        signal: request.signal,
      });
      // Metadata is framed into the body, never response headers:
      // header-heavy sites (YouTube) overflow Node's 16 KB header
      // limit in the dev proxy and fail as 500/502. See
      // frame-fetch-result.ts.
      return new Response(frameFetchResult(result) as Uint8Array<ArrayBuffer>, {
        status: 200,
        headers: {
          'content-type': 'application/octet-stream',
          'x-dockflow-frame': '1',
        },
      });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'upstream fetch failed' },
        { status: fetchErrorStatus(error, request.signal.aborted) },
      );
    }
  }

  return Response.json({ error: 'not found' }, { status: 404 });
}
