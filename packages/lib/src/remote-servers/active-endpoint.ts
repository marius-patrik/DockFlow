import { isNativeClientOrigin } from './native-client-origin';
import type { RemoteServerEntry } from './remote-server-types';
import { resolveRemoteServerEndpoints } from './resolve-remote-server-endpoints';

/**
 * The one active remote server every client endpoint derives from
 * (.agents/plans/remote-server-login.md, slice 2A endpoint plumbing).
 *
 * `null` is the same-origin deployment the client was served from:
 * relative `/api/...` paths and `window.location` WebSockets, exactly
 * the pre-registry behaviour, so selecting no server changes nothing.
 * Selecting an entry re-points auth, tRPC, WS, SSE and every relative
 * `/api` call at that entry's origin together — nothing is hardcoded
 * to any deployment, and no endpoint keeps talking to the old server.
 *
 * Switching is an isolation boundary: the epoch increments, teardown
 * handlers run (sockets close, session refetches), subscribers are
 * notified so provider trees remount with a fresh query cache, and
 * cache/mirror namespaces are scoped `serverId:userId` so one
 * server's data can never surface under another.
 */

let active: RemoteServerEntry | null = null;
let epoch = 0;
const listeners = new Set<() => void>();
const teardownHandlers = new Set<() => void>();

export function getActiveRemoteServer(): RemoteServerEntry | null {
  return active;
}

export function getActiveRemoteServerId(): string | null {
  return active?.id ?? null;
}

/** Increments on every server switch; async work captures and rechecks it. */
export function currentEndpointEpoch(): number {
  return epoch;
}

export function isCurrentEndpointEpoch(candidate: number): boolean {
  return candidate === epoch;
}

export function subscribeActiveRemoteServer(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Register cleanup that must run when the active server changes
 * (close sockets, drop per-server clients). Handlers run before
 * subscribers are notified, and a throwing handler never blocks the
 * switch or the remaining handlers.
 */
export function onEndpointTeardown(handler: () => void): () => void {
  teardownHandlers.add(handler);
  return () => teardownHandlers.delete(handler);
}

/**
 * Point every endpoint at `entry` (or back to same-origin with null).
 * Re-selecting the same id+origin is a no-op. Returns the epoch.
 */
export function setActiveRemoteServer(entry: RemoteServerEntry | null): number {
  if (entry?.id === active?.id && entry?.origin === active?.origin) return epoch;
  active = entry;
  epoch += 1;
  for (const handler of teardownHandlers) {
    try {
      handler();
    } catch {
      // Teardown is best-effort; isolation comes from the epoch bump
      // and the provider remount, not from any single handler.
    }
  }
  for (const listener of listeners) listener();
  return epoch;
}

function assertApiPath(path: string): void {
  // Fail closed: only same-server absolute paths may be re-pointed.
  // Absolute or protocol-relative URLs would leak the session cookie
  // (credentials: 'include') to a third party.
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error(`endpoint path must be an absolute path, got: ${path}`);
  }
}

/**
 * URL for an HTTP endpoint on the active server. Same-origin keeps
 * the relative path untouched; a remote entry yields its absolute URL.
 */
export function endpointUrl(path: string): string {
  assertApiPath(path);
  return active ? resolveRemoteServerEndpoints(active).apiUrl(path) : path;
}

/** WebSocket URL for a path on the active server (ws/wss by scheme). */
export function endpointWsUrl(path: string, fallbackOrigin?: string): string {
  assertApiPath(path);
  if (active) return resolveRemoteServerEndpoints(active).wsUrl(path);
  const origin = fallbackOrigin ?? (typeof window === 'undefined' ? null : window.location.origin);
  if (!origin) throw new Error('endpointWsUrl needs a fallback origin outside the browser');
  const base = new URL(origin);
  return `${base.protocol === 'https:' ? 'wss:' : 'ws:'}//${base.host}${path}`;
}

/**
 * Credentials mode for endpoint fetches: a remote origin needs
 * 'include' for its session cookie; same-origin keeps the default.
 */
export function endpointCredentials(): RequestCredentials {
  return active ? 'include' : 'same-origin';
}

/**
 * Cache/mirror namespace for one server+account pair. The same
 * userId on two servers is two different accounts, so both parts
 * scope every cache key and localStorage mirror.
 */
export function serverCacheNamespace(userId: string | null): string {
  return `${active?.id ?? 'same-origin'}:${userId ?? 'anonymous'}`;
}

/**
 * localStorage mirror key scoped to the active server+account.
 * Same-origin keeps the legacy `base:userId` key so existing mirrors
 * survive; a remote server gets `base:serverId:userId`.
 */
export function serverMirrorKey(baseKey: string, userId: string | null): string {
  return active
    ? `${baseKey}:${active.id}:${userId ?? 'anonymous'}`
    : `${baseKey}:${userId ?? 'anonymous'}`;
}

/**
 * Rewrite a request aimed at the serving origin onto the active
 * server. Used as the fetch implementation for clients whose base
 * URL is fixed at construction (Better Auth, tRPC): the path/query
 * are preserved, only the origin moves, and credentials follow.
 * Requests to any other origin pass through untouched.
 */
export function rewriteEndpointRequest(
  input: string | URL | Request,
  init: RequestInit | undefined,
  fallbackOrigin: string,
): { input: string | URL | Request; init: RequestInit | undefined } {
  if (!active) return { input, init };
  const raw = input instanceof Request ? input.url : String(input);
  let url: URL;
  try {
    url = new URL(raw, fallbackOrigin);
  } catch {
    return { input, init };
  }
  if (url.origin !== new URL(fallbackOrigin).origin && url.origin !== active.origin) {
    return { input, init };
  }
  const target = new URL(`${url.pathname}${url.search}`, active.origin).href;
  const nextInit: RequestInit = { ...init, credentials: 'include' };
  if (input instanceof Request) {
    return { input: new Request(target, input), init: nextInit };
  }
  return { input: target, init: nextInit };
}

/** Fetch that follows the active server; drop-in for fixed-base clients. */
export function endpointFetch(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  const fallbackOrigin =
    typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
  if (!active && isNativeClientOrigin(fallbackOrigin)) {
    // Unpaired native client: there is no same-origin server, only
    // the Tauri asset protocol, which answers /api/* with index.html.
    // That malformed payload crashed React on first launch; refuse
    // honestly instead and let the pairing picker do its job.
    const raw = input instanceof Request ? input.url : String(input);
    let pathname = raw;
    try {
      pathname = new URL(raw, fallbackOrigin).pathname;
    } catch {
      // Unparseable input falls through to fetch's own error.
    }
    if (pathname.startsWith('/api/')) {
      return Promise.reject(
        new Error('No Dockflow server paired yet: choose a server to continue'),
      );
    }
  }
  const rewritten = rewriteEndpointRequest(input, init, fallbackOrigin);
  return fetch(rewritten.input, rewritten.init);
}
