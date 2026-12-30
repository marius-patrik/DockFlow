import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { PayloadTooLargeError, readBodyWithCap } from './read-body-with-cap';
import { assertUpstreamUrlAllowed, type UpstreamPolicy } from './upstream-url';

/**
 * The one server-side upstream fetch (code-review High 8–10).
 *
 * - Redirects are followed manually (≤ `maxRedirects`); every hop passes
 *   the one SSRF guard (`assertUpstreamUrlAllowed`) before connecting.
 * - Credentials (`Authorization`, `Cookie`, embedded URL userinfo) are
 *   sent only to the origin they were issued for: a hop that changes
 *   origin or downgrades https→http drops them; same-origin hops keep
 *   them.
 * - The response body is read with a streaming cap
 *   (`readBodyWithCap`); a declared `content-length` over the cap is
 *   refused before reading a byte.
 * - Timeout and caller abort signal are honoured on every hop.
 */

export interface UpstreamFetchOptions {
  method?: string | undefined;
  headers?: [string, string][] | undefined;
  body?: ArrayBuffer | Uint8Array | null | undefined;
  /** SSRF policy for every hop (default: public destinations only). */
  policy?: UpstreamPolicy | undefined;
  /** Response body cap in bytes (default 64 MB). */
  maxBytes?: number | undefined;
  maxRedirects?: number | undefined;
  timeoutMs?: number | undefined;
  signal?: AbortSignal | undefined;
  /**
   * Follow redirects (default), or return the redirect response
   * itself — for callers resolving a `latest` Location without
   * downloading the target. The SSRF guard and body cap still apply.
   */
  followRedirects?: boolean | undefined;
  /** Explicit egress proxy (Bun fetch option), when env has none. */
  proxy?: string | undefined;
  /** Return a synthetic response instead of fetching (ad blocklist). */
  intercept?:
    | (((url: URL) => { status: number; statusText: string; body: string } | null) | undefined)
    | undefined;
}

export interface UpstreamFetchResult {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: Uint8Array;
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
 * Headers that must never cross an origin boundary on redirect:
 * session credentials plus per-user API keys (`Api-Key` /
 * `X-Api-Key`, e.g. the OpenSubtitles Keychain key).
 */
const CREDENTIAL_HEADERS = new Set(['authorization', 'cookie', 'api-key', 'x-api-key']);

function isCredentialDowngrade(from: URL, to: URL): boolean {
  return from.origin !== to.origin || (from.protocol === 'https:' && to.protocol === 'http:');
}

function stripCredentialHeaders(headers: Headers): void {
  for (const name of CREDENTIAL_HEADERS) headers.delete(name);
}

/** Embedded userinfo -> Basic Authorization scoped to that origin. */
function extractEmbeddedCredentials(url: URL, headers: Headers): URL {
  if (!url.username && !url.password) return url;
  const user = decodeURIComponent(url.username);
  const pass = decodeURIComponent(url.password);
  headers.set('authorization', `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`);
  const clean = new URL(url.href);
  clean.username = '';
  clean.password = '';
  return clean;
}

function collectResponseHeaders(response: Response): [string, string][] {
  const rawHeaders: [string, string][] = [];
  response.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    // fetch() already decompressed; forwarding these corrupts framing.
    // Hop-by-hop headers (transfer-encoding: chunked, connection, …)
    // describe the upstream connection and must not be replayed to
    // the client/SW Response, where they are invalid.
    if (
      lower === 'content-encoding' ||
      lower === 'content-length' ||
      lower === 'set-cookie' ||
      HOP_BY_HOP.has(lower)
    )
      return;
    rawHeaders.push([lower, value]);
  });
  const setCookies =
    typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  for (const cookie of setCookies) rawHeaders.push(['set-cookie', cookie]);
  return rawHeaders;
}

function initialHeaders(options: UpstreamFetchOptions): Headers {
  const headers = new Headers(options.headers ?? []);
  // Hop-by-hop headers describe this connection, never the upstream one.
  for (const name of HOP_BY_HOP) headers.delete(name);
  return headers;
}

async function readFinalResponse(
  response: Response,
  url: URL,
  maxBytes: number,
): Promise<UpstreamFetchResult> {
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > maxBytes) {
    await response.body?.cancel().catch((error: unknown) => {
      ignoreCaughtError(
        'read final response in fetch upstream',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    throw new PayloadTooLargeError(maxBytes);
  }
  return {
    status: response.status,
    statusText: response.statusText,
    headers: collectResponseHeaders(response),
    body: await readBodyWithCap(response.body, maxBytes),
    finalUrl: url.href,
  };
}

export async function fetchUpstream(
  rawUrl: string,
  options: UpstreamFetchOptions = {},
): Promise<UpstreamFetchResult> {
  const maxBytes = options.maxBytes ?? 64 * 1024 * 1024;
  const maxRedirects = options.maxRedirects ?? 10;
  const timeoutMs = options.timeoutMs ?? 30_000;
  let url = new URL(rawUrl);
  let method = (options.method ?? 'GET').toUpperCase();
  let body: ArrayBuffer | Uint8Array | null = options.body ?? null;
  // Mutable across hops: credential headers are deleted in place when a
  // hop leaves the origin they were issued for, and never come back.
  const headers = initialHeaders(options);
  let credentialOrigin: string | null = [...CREDENTIAL_HEADERS].some((name) => headers.has(name))
    ? url.origin
    : null;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (url.username || url.password) credentialOrigin = url.origin;
    url = extractEmbeddedCredentials(url, headers);
    if (credentialOrigin !== null && credentialOrigin !== url.origin) {
      stripCredentialHeaders(headers);
      credentialOrigin = null;
    }
    await assertUpstreamUrlAllowed(url, options.policy ?? {});
    const intercepted = options.intercept?.(url);
    if (intercepted) {
      return {
        status: intercepted.status,
        statusText: intercepted.statusText,
        headers: [['content-type', 'text/plain; charset=utf-8']],
        body: new TextEncoder().encode(intercepted.body),
        finalUrl: url.href,
      };
    }
    const signals = [AbortSignal.timeout(timeoutMs)];
    if (options.signal) signals.push(options.signal);
    const response = await fetch(url, {
      method,
      headers,
      body: method === 'GET' || method === 'HEAD' ? undefined : (body ?? undefined),
      redirect: 'manual',
      signal: AbortSignal.any(signals),
      ...(options.proxy ? { proxy: options.proxy } : {}),
    } as RequestInit);
    const location = response.headers.get('location');
    if (
      options.followRedirects !== false &&
      [301, 302, 303, 307, 308].includes(response.status) &&
      location
    ) {
      await response.body?.cancel().catch((error: unknown) => {
        ignoreCaughtError(
          'fetch upstream',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      });
      const next = new URL(location, url);
      if (isCredentialDowngrade(url, next)) {
        stripCredentialHeaders(headers);
        credentialOrigin = null;
      }
      if (
        response.status === 303 ||
        ((response.status === 301 || response.status === 302) && method === 'POST')
      ) {
        method = 'GET';
        body = null;
        headers.delete('content-type');
        headers.delete('content-length');
      }
      url = next;
      continue;
    }
    return readFinalResponse(response, url, maxBytes);
  }
  throw new Error('Too many redirects');
}
