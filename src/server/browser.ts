import dns from 'node:dns/promises';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, ilike, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import {
  browserBookmarks,
  browserDownloads,
  browserHistory,
  browserSessions,
} from '../db/browser-schema';
import { blocklistRegexes, isBlockedHostname } from '../lib/browser-blocklist';
import type { Session } from './auth';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Browser panel server: wisp websocket, scramjet asset serving, the
 * server-mediated fetch/WebSocket transport, download-to-workspace, and
 * the `browserRouter` tRPC router (history/bookmarks/downloads/session).
 *
 * Why a server-mediated transport instead of libcurl/epoxy-over-wisp:
 * @mercuryworkshop/scramjet@2.1 is core only — the controller and the
 * TLS-capable transports (@mercuryworkshop/libcurl-transport /
 * epoxy-transport) are separate packages that are NOT installed, and
 * bare-mux likewise needs a transport module. Without one, a browser
 * cannot speak TLS over a wisp TCP stream. So the ProxyTransport the
 * scramjet client/SW use (public/scramjet/transport.js) calls this
 * server, which fetches upstream with Bun fetch / WebSocket. The wisp
 * endpoint below is fully implemented and auth-gated so a libcurl/epoxy
 * transport can be dropped in later without server changes.
 *
 * Wiring (see /tmp/browser-integration.md): in src/server/index.ts call
 * handleBrowserRequest() before the tRPC branch, extend SocketData with
 * BrowserSocketData, and delegate websocket open/message/close for
 * kind 'browser-wisp' | 'browser-ws' to browserWebSocketHandlers.
 */

// wisp-js ships no TypeScript types.
// @ts-expect-error untyped package
import { server as wispServer } from '@mercuryworkshop/wisp-js/server';

interface WispServerModule {
  ServerConnection: new (
    ws: unknown,
    path: string,
    options?: { wisp_version?: number },
  ) => { setup: () => Promise<void>; run: () => Promise<void> };
  options: {
    hostname_blacklist: RegExp[] | null;
    allow_private_ips: boolean;
    allow_loopback_ips: boolean;
    allow_direct_ip: boolean;
    wisp_motd: string | null;
  };
}
const wisp = wispServer as WispServerModule;
wisp.options.wisp_motd = 'Dockflow browser wisp endpoint';
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;

/** Toggle ad/tracker blocking at the wisp layer (global to wisp-js). */
export function setWispAdBlock(enabled: boolean): void {
  wisp.options.hostname_blacklist = enabled ? blocklistRegexes() : null;
}
setWispAdBlock(true);

// --- shared helpers ----------------------------------------------------------

const ROOT = process.cwd();
export const BROWSER_DOWNLOADS_DIR = path.join(ROOT, 'downloads');
const MAX_DOWNLOAD_BYTES = 100 * 1024 * 1024;
const MAX_FETCH_BODY_BYTES = 64 * 1024 * 1024;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  const lower = ip.toLowerCase();
  return (
    lower === '::1' ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('::ffff:127.') ||
    lower.startsWith('::ffff:10.') ||
    lower.startsWith('::ffff:192.168.')
  );
}

/**
 * SSRF guard for upstream fetches: http(s) only, cloud metadata always
 * blocked, private/loopback destinations blocked unless the user enabled
 * browser.allowLocalNetwork (forwarded as a header by the transport).
 * DNS is resolved and checked; a TOCTOU/rebinding window remains because
 * fetch re-resolves — acceptable for a local single-user dev server,
 * noted in the integration notes.
 */
export async function assertUpstreamAllowed(
  url: URL,
  options: { allowLocalNetwork?: boolean } = {},
): Promise<void> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Blocked scheme ${url.protocol}`);
  }
  const host = url.hostname.toLowerCase();
  if (host === 'metadata.google.internal' || host === '169.254.169.254') {
    throw new Error('Blocked metadata endpoint');
  }
  if (options.allowLocalNetwork) return;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local network destinations are disabled (browser.allowLocalNetwork)');
  }
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await dns.lookup(host, { all: true }).catch(() => {
        throw new Error(`DNS lookup failed for ${host}`);
      });
  for (const { address } of addresses) {
    if (isPrivateIp(address)) {
      throw new Error('Private/loopback destinations are disabled (browser.allowLocalNetwork)');
    }
  }
}

/** Path-safe download filename: basename only, no traversal, no dotfiles. */
export function safeDownloadFilename(raw: string, fallback = 'download'): string {
  const base = raw.split(/[\\/]/).pop() ?? '';
  const cleaned = base
    // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping control chars from filenames is the point
    .replace(/[<>:"|?*\u0000-\u001f]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 180);
  return cleaned || fallback;
}

export function filenameFromUrl(url: string, contentDisposition?: string | null): string {
  if (contentDisposition) {
    const star = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
    const plain = /filename="?([^";]+)"?/i.exec(contentDisposition);
    const candidate = star?.[1] ?? plain?.[1];
    if (candidate) {
      try {
        return safeDownloadFilename(decodeURIComponent(candidate));
      } catch {
        return safeDownloadFilename(candidate);
      }
    }
  }
  try {
    const pathname = new URL(url).pathname;
    const last = pathname.split('/').filter(Boolean).pop();
    if (last) return safeDownloadFilename(decodeURIComponent(last));
  } catch {
    // fall through
  }
  return 'download';
}

/** Resolve a path inside downloads/, refusing anything that escapes it. */
export function resolveDownloadPath(filename: string): string {
  const resolved = path.resolve(BROWSER_DOWNLOADS_DIR, safeDownloadFilename(filename));
  if (!resolved.startsWith(`${BROWSER_DOWNLOADS_DIR}${path.sep}`)) {
    throw new Error('Download path escapes downloads/');
  }
  return resolved;
}

async function uniqueDownloadPath(filename: string): Promise<string> {
  const safe = safeDownloadFilename(filename);
  const ext = path.extname(safe);
  const stem = ext ? safe.slice(0, -ext.length) : safe;
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const candidate = resolveDownloadPath(attempt === 0 ? safe : `${stem} (${attempt})${ext}`);
    try {
      await stat(candidate);
    } catch {
      return candidate;
    }
  }
  return resolveDownloadPath(`${stem}-${Date.now()}${ext}`);
}

// --- upstream fetch (transport + downloads) ----------------------------------

export interface UpstreamFetchResult {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: ArrayBuffer;
  finalUrl: string;
}

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

/**
 * Fetch upstream following redirects manually so every hop passes the
 * SSRF + blocklist checks. Response bodies are buffered (the transport
 * protocol is request/response); range requests are forwarded as-is.
 */
export async function upstreamFetch(
  rawUrl: string,
  init: {
    method?: string;
    headers?: [string, string][];
    body?: ArrayBuffer | null;
    allowLocalNetwork?: boolean;
    adBlock?: boolean;
    maxBytes?: number;
  } = {},
): Promise<UpstreamFetchResult> {
  let url = new URL(rawUrl);
  let method = (init.method ?? 'GET').toUpperCase();
  let body = init.body ?? null;
  const maxBytes = init.maxBytes ?? MAX_FETCH_BODY_BYTES;

  for (let hop = 0; hop <= 10; hop += 1) {
    await assertUpstreamAllowed(url, { allowLocalNetwork: init.allowLocalNetwork });
    if (init.adBlock && isBlockedHostname(url.hostname)) {
      return {
        status: 403,
        statusText: 'Blocked by Dockflow ad/tracker blocklist',
        headers: [['content-type', 'text/plain; charset=utf-8']],
        body: new TextEncoder().encode('Blocked by Dockflow ad/tracker blocklist')
          .buffer as ArrayBuffer,
        finalUrl: url.href,
      };
    }
    const headers = new Headers();
    for (const [key, value] of init.headers ?? []) {
      if (!HOP_BY_HOP.has(key.toLowerCase())) headers.append(key, value);
    }
    if (!headers.has('user-agent')) {
      headers.set(
        'user-agent',
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 DockflowBrowser/1.0',
      );
    }
    const response = await fetch(url, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : (body ?? undefined),
      redirect: 'manual',
    });
    const location = response.headers.get('location');
    if ([301, 302, 303, 307, 308].includes(response.status) && location) {
      await response.body?.cancel().catch(() => undefined);
      url = new URL(location, url);
      if (
        response.status === 303 ||
        ((response.status === 301 || response.status === 302) && method === 'POST')
      ) {
        method = 'GET';
        body = null;
      }
      continue;
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      throw new Error(`Upstream body exceeds ${Math.round(maxBytes / 1024 / 1024)} MB limit`);
    }
    const rawHeaders: [string, string][] = [];
    response.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      // fetch() already decompressed; forwarding these would corrupt framing.
      if (lower === 'content-encoding' || lower === 'content-length' || lower === 'set-cookie')
        return;
      rawHeaders.push([lower, value]);
    });
    const setCookies =
      typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
    for (const cookie of setCookies) rawHeaders.push(['set-cookie', cookie]);
    return {
      status: response.status,
      statusText: response.statusText,
      headers: rawHeaders,
      body: buffer,
      finalUrl: url.href,
    };
  }
  throw new Error('Too many redirects');
}

// --- HTTP routes ---------------------------------------------------------------

const ASSET_FILES: Record<string, { file: string; type: string }> = {
  'scramjet.js': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet.js',
    type: 'text/javascript; charset=utf-8',
  },
  'scramjet.wasm': {
    file: 'node_modules/@mercuryworkshop/scramjet/dist/scramjet.wasm',
    type: 'application/wasm',
  },
  'eruda.js': { file: 'node_modules/eruda/eruda.js', type: 'text/javascript; charset=utf-8' },
};

/** Paths of the servable scramjet/eruda assets (smoke script + notes). */
export function browserAssetPaths(): { name: string; path: string }[] {
  return Object.entries(ASSET_FILES).map(([name, asset]) => ({
    name,
    path: path.join(ROOT, asset.file),
  }));
}

export type BrowserSocketData =
  | { kind: 'browser-wisp'; userId: string; adBlock: boolean; allowLocalNetwork: boolean }
  | { kind: 'browser-ws'; userId: string; adBlock: boolean; allowLocalNetwork: boolean };

interface BrowserSocketState {
  wispShim?: WispSocketShim;
  upstream?: WebSocket;
  upstreamReady?: boolean;
  queue?: (string | ArrayBuffer)[];
  handshakeDone?: boolean;
}
const socketStates = new WeakMap<object, BrowserSocketState>();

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
    const file = Bun.file(path.join(ROOT, asset.file));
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
      method?: string;
      headers?: [string, string][];
      bodyBase64?: string | null;
    };
    try {
      payload = (await request.json()) as typeof payload;
    } catch {
      return Response.json({ error: 'invalid JSON body' }, { status: 400 });
    }
    if (!payload.url) return Response.json({ error: 'url required' }, { status: 400 });
    try {
      const body = payload.bodyBase64
        ? (Buffer.from(payload.bodyBase64, 'base64').buffer as ArrayBuffer)
        : null;
      const result = await upstreamFetch(payload.url, {
        method: payload.method,
        headers: payload.headers ?? [],
        body,
        adBlock,
        allowLocalNetwork,
      });
      return new Response(result.body, {
        status: 200,
        headers: {
          'content-type': 'application/octet-stream',
          'x-dockflow-status': String(result.status),
          'x-dockflow-status-text': encodeURIComponent(result.statusText),
          'x-dockflow-final-url': encodeURIComponent(result.finalUrl),
          'x-dockflow-headers': Buffer.from(JSON.stringify(result.headers)).toString('base64'),
        },
      });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'upstream fetch failed' },
        { status: 502 },
      );
    }
  }

  return Response.json({ error: 'not found' }, { status: 404 });
}

// --- websocket handlers (wisp + proxied-page WS relay) -------------------------

type BunSocket = Bun.ServerWebSocket<BrowserSocketData>;

/** DOM-WebSocket-shaped shim so wisp-js ServerConnection runs on Bun WS. */
class WispSocketShim {
  binaryType = 'arraybuffer';
  readyState = 1;
  OPEN = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: ArrayBuffer }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(private socket: BunSocket) {}
  get bufferedAmount(): number {
    return typeof this.socket.getBufferedAmount === 'function'
      ? this.socket.getBufferedAmount()
      : 0;
  }
  send(data: ArrayBuffer | Uint8Array): void {
    this.socket.send(data as ArrayBuffer);
  }
  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.socket.close(code, reason);
  }
  deliver(message: string | Buffer): void {
    const data =
      typeof message === 'string'
        ? new TextEncoder().encode(message).buffer
        : (message.buffer.slice(
            message.byteOffset,
            message.byteOffset + message.byteLength,
          ) as ArrayBuffer);
    this.onmessage?.({ data });
  }
}

// NUL-prefixed control frames cannot collide with page data.
const WS_CONTROL_PREFIX = '\u0000dockflow:';

export const browserWebSocketHandlers = {
  open(ws: BunSocket): void {
    const state: BrowserSocketState = { queue: [] };
    socketStates.set(ws, state);
    if (ws.data.kind === 'browser-wisp') {
      // wisp-js options are global; last connection wins for the toggle.
      // Per-request enforcement lives in the fetch transport regardless.
      setWispAdBlock(ws.data.adBlock);
      wisp.options.allow_private_ips = ws.data.allowLocalNetwork;
      wisp.options.allow_loopback_ips = ws.data.allowLocalNetwork;
      const shim = new WispSocketShim(ws);
      state.wispShim = shim;
      const connection = new wisp.ServerConnection(shim, '/api/browser/wisp/', {
        wisp_version: 2,
      });
      void (async () => {
        try {
          await connection.setup();
          await connection.run();
        } catch {
          ws.close();
        }
      })();
    }
    // browser-ws: wait for the handshake frame {target,protocols,headers}.
  },

  message(ws: BunSocket, message: string | Buffer): void {
    const state = socketStates.get(ws);
    if (!state) return;
    if (ws.data.kind === 'browser-wisp') {
      state.wispShim?.deliver(message);
      return;
    }
    if (!state.handshakeDone) {
      state.handshakeDone = true;
      void openUpstreamWebSocket(ws, state, message);
      return;
    }
    if (state.upstreamReady && state.upstream) {
      state.upstream.send(message as string);
    } else {
      state.queue?.push(
        typeof message === 'string'
          ? message
          : (message.buffer.slice(
              message.byteOffset,
              message.byteOffset + message.byteLength,
            ) as ArrayBuffer),
      );
    }
  },

  close(ws: BunSocket): void {
    const state = socketStates.get(ws);
    if (state?.wispShim) {
      state.wispShim.readyState = 3;
      state.wispShim.onclose?.();
    }
    state?.upstream?.close();
    socketStates.delete(ws);
  },
};

async function openUpstreamWebSocket(
  ws: BunSocket,
  state: BrowserSocketState,
  handshake: string | Buffer,
): Promise<void> {
  try {
    const text = typeof handshake === 'string' ? handshake : handshake.toString('utf8');
    const parsed = JSON.parse(text) as {
      target: string;
      protocols?: string[];
      headers?: [string, string][];
    };
    const target = new URL(parsed.target);
    if (target.protocol !== 'ws:' && target.protocol !== 'wss:') {
      throw new Error(`Blocked scheme ${target.protocol}`);
    }
    const httpUrl = new URL(target.href);
    httpUrl.protocol = target.protocol === 'wss:' ? 'https:' : 'http:';
    await assertUpstreamAllowed(httpUrl, { allowLocalNetwork: ws.data.allowLocalNetwork });
    if (ws.data.adBlock && isBlockedHostname(target.hostname)) {
      throw new Error('Blocked by Dockflow ad/tracker blocklist');
    }
    const headers: Record<string, string> = {};
    for (const [key, value] of parsed.headers ?? []) {
      if (!HOP_BY_HOP.has(key.toLowerCase())) headers[key] = value;
    }
    // Bun's WebSocket client accepts headers/protocols via options object.
    const upstream = new WebSocket(target.href, {
      headers,
      protocols: parsed.protocols?.length ? parsed.protocols : undefined,
    } as unknown as string[]);
    upstream.binaryType = 'arraybuffer';
    state.upstream = upstream;
    upstream.onopen = () => {
      state.upstreamReady = true;
      ws.send(
        `${WS_CONTROL_PREFIX}${JSON.stringify({ type: 'open', protocol: upstream.protocol ?? '' })}`,
      );
      for (const queued of state.queue ?? []) upstream.send(queued as string);
      state.queue = [];
    };
    upstream.onmessage = (event) => {
      ws.send(event.data as string);
    };
    upstream.onclose = (event) => {
      ws.send(
        `${WS_CONTROL_PREFIX}${JSON.stringify({ type: 'close', code: event.code, reason: event.reason })}`,
      );
      ws.close();
    };
    upstream.onerror = () => {
      ws.send(`${WS_CONTROL_PREFIX}${JSON.stringify({ type: 'error', error: 'upstream error' })}`);
    };
  } catch (error) {
    ws.send(
      `${WS_CONTROL_PREFIX}${JSON.stringify({
        type: 'error',
        error: error instanceof Error ? error.message : 'upstream connect failed',
      })}`,
    );
    ws.close();
  }
}

// --- downloads -----------------------------------------------------------------

export async function downloadToWorkspace(
  userId: string,
  rawUrl: string,
  options: { filename?: string; adBlock?: boolean; allowLocalNetwork?: boolean } = {},
): Promise<{ id: number; filename: string; path: string; sizeBytes: number }> {
  const db = requireDb();
  const result = await upstreamFetch(rawUrl, {
    adBlock: options.adBlock ?? true,
    allowLocalNetwork: options.allowLocalNetwork,
    maxBytes: MAX_DOWNLOAD_BYTES,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Download failed: upstream ${result.status} ${result.statusText}`,
    });
  }
  const headerMap = new Map(result.headers.map(([k, v]) => [k.toLowerCase(), v]));
  const filename = safeDownloadFilename(
    options.filename ?? filenameFromUrl(result.finalUrl, headerMap.get('content-disposition')),
  );
  await mkdir(BROWSER_DOWNLOADS_DIR, { recursive: true });
  const target = await uniqueDownloadPath(filename);
  await writeFile(target, Buffer.from(result.body));
  const relativePath = path.relative(ROOT, target).split(path.sep).join('/');
  const [row] = await db
    .insert(browserDownloads)
    .values({
      userId,
      url: rawUrl,
      filename: path.basename(target),
      path: relativePath,
      mimeType: headerMap.get('content-type') ?? null,
      sizeBytes: result.body.byteLength,
      status: 'complete',
      completedAt: new Date(),
    })
    .returning({ id: browserDownloads.id });
  return {
    id: row.id,
    filename: path.basename(target),
    path: relativePath,
    sizeBytes: result.body.byteLength,
  };
}

/** Stream a previously downloaded file (owner-scoped) for re-download. */
export async function browserDownloadFileResponse(
  userId: string,
  id: number,
): Promise<Response | null> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(browserDownloads)
    .where(and(eq(browserDownloads.id, id), eq(browserDownloads.userId, userId)))
    .limit(1);
  if (!row) return null;
  const resolved = resolveDownloadPath(row.filename);
  try {
    await stat(resolved);
  } catch {
    return null;
  }
  const stream = createReadStream(resolved);
  return new Response(stream as unknown as BodyInit, {
    headers: {
      'content-type': row.mimeType ?? 'application/octet-stream',
      'content-disposition': `attachment; filename="${row.filename.replace(/"/g, '')}"`,
    },
  });
}

// --- tRPC router ---------------------------------------------------------------

const urlInput = z.string().min(1).max(8192);
const tabInput = z.object({
  id: z.string().min(1).max(128),
  url: z.string().max(8192),
  title: z.string().max(512).default(''),
  private: z.boolean().default(false),
});

function historyRow(row: typeof browserHistory.$inferSelect) {
  return {
    ...row,
    lastVisitedAt: row.lastVisitedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}
function bookmarkRow(row: typeof browserBookmarks.$inferSelect) {
  return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}
function downloadRow(row: typeof browserDownloads.$inferSelect) {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

export const browserRouter = t.router({
  history: t.router({
    list: protectedProcedure
      .input(
        z
          .object({
            query: z.string().max(256).optional(),
            limit: z.number().int().min(1).max(500).default(100),
          })
          .optional(),
      )
      .query(async ({ ctx, input }) => {
        const db = requireDb();
        const query = input?.query?.trim();
        const rows = await db
          .select()
          .from(browserHistory)
          .where(
            query
              ? and(
                  eq(browserHistory.userId, ctx.session.user.id),
                  or(
                    ilike(browserHistory.url, `%${query}%`),
                    ilike(browserHistory.title, `%${query}%`),
                  ),
                )
              : eq(browserHistory.userId, ctx.session.user.id),
          )
          .orderBy(desc(browserHistory.lastVisitedAt))
          .limit(input?.limit ?? 100);
        return rows.map(historyRow);
      }),
    add: protectedProcedure
      .input(
        z.object({
          url: urlInput,
          title: z.string().max(512).default(''),
          faviconUrl: z.string().max(2048).nullable().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const userId = ctx.session.user.id;
        const [existing] = await db
          .select()
          .from(browserHistory)
          .where(and(eq(browserHistory.userId, userId), eq(browserHistory.url, input.url)))
          .limit(1);
        if (existing) {
          const [updated] = await db
            .update(browserHistory)
            .set({
              title: input.title || existing.title,
              faviconUrl: input.faviconUrl ?? existing.faviconUrl,
              visitCount: existing.visitCount + 1,
              lastVisitedAt: new Date(),
            })
            .where(eq(browserHistory.id, existing.id))
            .returning();
          return historyRow(updated);
        }
        const [created] = await db
          .insert(browserHistory)
          .values({
            userId,
            url: input.url,
            title: input.title,
            faviconUrl: input.faviconUrl ?? null,
          })
          .returning();
        // Prune to the newest 5000 entries per user.
        const stale = await db
          .select({ id: browserHistory.id, lastVisitedAt: browserHistory.lastVisitedAt })
          .from(browserHistory)
          .where(eq(browserHistory.userId, userId))
          .orderBy(desc(browserHistory.lastVisitedAt))
          .limit(1)
          .offset(5000);
        if (stale[0]) {
          await db
            .delete(browserHistory)
            .where(
              and(
                eq(browserHistory.userId, userId),
                lt(browserHistory.lastVisitedAt, stale[0].lastVisitedAt),
              ),
            );
        }
        return historyRow(created);
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(browserHistory)
          .where(
            and(eq(browserHistory.id, input.id), eq(browserHistory.userId, ctx.session.user.id)),
          );
        return { ok: true };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserHistory).where(eq(browserHistory.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  bookmarks: t.router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(browserBookmarks)
        .where(eq(browserBookmarks.userId, ctx.session.user.id))
        .orderBy(browserBookmarks.sortOrder, desc(browserBookmarks.createdAt));
      return rows.map(bookmarkRow);
    }),
    add: protectedProcedure
      .input(
        z.object({
          url: urlInput,
          title: z.string().max(512).default(''),
          faviconUrl: z.string().max(2048).nullable().optional(),
          folder: z.string().max(256).default(''),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const userId = ctx.session.user.id;
        const [existing] = await db
          .select()
          .from(browserBookmarks)
          .where(and(eq(browserBookmarks.userId, userId), eq(browserBookmarks.url, input.url)))
          .limit(1);
        if (existing) return bookmarkRow(existing);
        const [created] = await db
          .insert(browserBookmarks)
          .values({ userId, ...input, faviconUrl: input.faviconUrl ?? null })
          .returning();
        return bookmarkRow(created);
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number().int(),
          title: z.string().max(512).optional(),
          folder: z.string().max(256).optional(),
          sortOrder: z.number().int().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const { id, ...patch } = input;
        const [updated] = await db
          .update(browserBookmarks)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(browserBookmarks.id, id), eq(browserBookmarks.userId, ctx.session.user.id)))
          .returning();
        if (!updated) throw new TRPCError({ code: 'NOT_FOUND', message: 'Bookmark not found' });
        return bookmarkRow(updated);
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(browserBookmarks)
          .where(
            and(
              eq(browserBookmarks.id, input.id),
              eq(browserBookmarks.userId, ctx.session.user.id),
            ),
          );
        return { ok: true };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserBookmarks).where(eq(browserBookmarks.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  downloads: t.router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(browserDownloads)
        .where(eq(browserDownloads.userId, ctx.session.user.id))
        .orderBy(desc(browserDownloads.createdAt))
        .limit(200);
      return rows.map(downloadRow);
    }),
    create: protectedProcedure
      .input(
        z.object({
          url: urlInput,
          filename: z.string().max(256).optional(),
          adBlock: z.boolean().default(true),
          allowLocalNetwork: z.boolean().default(false),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await downloadToWorkspace(ctx.session.user.id, input.url, input);
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          throw new TRPCError({
            code: 'BAD_GATEWAY',
            message: error instanceof Error ? error.message : 'Download failed',
          });
        }
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(browserDownloads)
          .where(
            and(
              eq(browserDownloads.id, input.id),
              eq(browserDownloads.userId, ctx.session.user.id),
            ),
          );
        return { ok: true };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserDownloads).where(eq(browserDownloads.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  session: t.router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(browserSessions)
        .where(eq(browserSessions.userId, ctx.session.user.id))
        .limit(1);
      if (!row) return { tabs: [], restoreOnLaunch: true, updatedAt: null };
      return {
        tabs: row.tabs as z.infer<typeof tabInput>[],
        restoreOnLaunch: row.restoreOnLaunch,
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
    save: protectedProcedure
      .input(
        z.object({
          tabs: z.array(tabInput).max(100),
          restoreOnLaunch: z.boolean().optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        // Private tabs are never persisted, even if a client sends them.
        const tabs = input.tabs.filter(
          (tab) => !tab.private && tab.url && tab.url !== 'about:newtab',
        );
        const updatedAt = new Date();
        await db
          .insert(browserSessions)
          .values({
            userId: ctx.session.user.id,
            tabs,
            restoreOnLaunch: input.restoreOnLaunch ?? true,
            updatedAt,
          })
          .onConflictDoUpdate({
            target: browserSessions.userId,
            set: {
              tabs,
              ...(input.restoreOnLaunch !== undefined
                ? { restoreOnLaunch: input.restoreOnLaunch }
                : {}),
              updatedAt,
            },
          });
        return { tabs, updatedAt: updatedAt.toISOString() };
      }),
    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb();
      await db.delete(browserSessions).where(eq(browserSessions.userId, ctx.session.user.id));
      return { ok: true };
    }),
  }),

  /** Clear browsing data server-side (history/bookmarks/downloads/session). */
  clearData: protectedProcedure
    .input(
      z.object({
        history: z.boolean().default(false),
        bookmarks: z.boolean().default(false),
        downloads: z.boolean().default(false),
        session: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      if (input.history) await db.delete(browserHistory).where(eq(browserHistory.userId, userId));
      if (input.bookmarks)
        await db.delete(browserBookmarks).where(eq(browserBookmarks.userId, userId));
      if (input.downloads)
        await db.delete(browserDownloads).where(eq(browserDownloads.userId, userId));
      if (input.session) await db.delete(browserSessions).where(eq(browserSessions.userId, userId));
      return { ok: true };
    }),
});
