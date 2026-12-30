import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/**
 * CORS + CSRF origin policy for the remote-client host shell
 * (.agents/notes/plans/remote-server-login.md): the client may be served from a
 * different origin than this server and calls it credentialed
 * (Better Auth `credentials: 'include'`, tRPC, SSE, WebSockets), so
 * cross-origin access is an exact-origin allowlist — the operator's
 * PUBLIC_URL + TRUSTED_ORIGINS from resolve-server-config.ts, the same
 * list Better Auth trusts. Invariants:
 *
 * - `Access-Control-Allow-Origin` is only ever the request's exact
 *   Origin when that origin is same-origin or allowlisted; never `*`
 *   on a credentialed response (browsers reject it, and it would
 *   expose session responses to any site).
 * - An empty allowlist means same-origin only: no third-party origin
 *   gets CORS headers, and cross-origin mutations are refused.
 * - Requests with no Origin header (curl, native clients, MCP bearer
 *   clients) are not a browser CSRF vector and pass unchanged;
 *   authentication still applies downstream.
 * - Mutating methods, WebSocket upgrades and the ACP SSE stream with
 *   a present-but-untrusted Origin are refused (403) before routing:
 *   CORS alone only hides the response, it does not stop the request
 *   (and WebSockets are not subject to CORS at all — CSWSH).
 * - `/api/health` stays readable cross-origin without credentials so
 *   a client can tell "server reachable, origin not trusted yet"
 *   apart from "server down"; it carries no session data.
 */

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Headers the auth/tRPC/agent clients actually send cross-origin. */
const ALLOWED_REQUEST_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'range',
  'x-requested-with',
  // tRPC client marker + Better Auth client fetch options.
  'x-trpc-source',
  'x-skip-oauth-proxy',
]);

const ALLOWED_METHODS = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS';

/** Response headers cross-origin media/download code needs to read. */
const EXPOSED_HEADERS = 'accept-ranges, content-disposition, content-length, content-range';

const PREFLIGHT_MAX_AGE_SECONDS = 600;

export type OriginDecision = 'no-origin' | 'same-origin' | 'allowed' | 'denied';

/**
 * Classify a request's Origin against the exact-origin allowlist.
 * `Origin: null` (sandboxed frames, some redirects) is never trusted.
 */
export function classifyOrigin(
  request: Request,
  allowedOrigins: readonly string[],
): OriginDecision {
  const origin = request.headers.get('origin');
  if (!origin) return 'no-origin';
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch (error) {
    ignoreCaughtError(
      'classify origin in cors',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return 'denied';
  }
  if (origin === requestOrigin) return 'same-origin';
  return allowedOrigins.includes(origin) ? 'allowed' : 'denied';
}

function isPreflight(request: Request): boolean {
  return (
    request.method === 'OPTIONS' &&
    request.headers.has('origin') &&
    request.headers.has('access-control-request-method')
  );
}

/** Paths whose GET is a long-lived credentialed stream, not a read. */
function isCredentialedStream(request: Request, pathname: string): boolean {
  if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') return true;
  return pathname === '/api/acp/events';
}

function appendVary(headers: Headers, value: string): void {
  const existing = headers.get('vary');
  if (!existing) {
    headers.set('vary', value);
    return;
  }
  const parts = existing.split(',').map((part) => part.trim().toLowerCase());
  if (!parts.includes(value.toLowerCase()) && !parts.includes('*')) {
    headers.set('vary', `${existing}, ${value}`);
  }
}

function setCorsHeaders(
  request: Request,
  headers: Headers,
  allowedOrigins: readonly string[],
): void {
  const decision = classifyOrigin(request, allowedOrigins);
  appendVary(headers, 'Origin');
  if (decision === 'allowed' || decision === 'same-origin') {
    // Exact origin echo only — never `*` alongside credentials.
    headers.set('access-control-allow-origin', request.headers.get('origin') as string);
    headers.set('access-control-allow-credentials', 'true');
    headers.set('access-control-expose-headers', EXPOSED_HEADERS);
  } else if (decision === 'denied') {
    // Strip any downstream wildcard (e.g. HLS segments) so an
    // untrusted origin cannot read a credentialed response.
    headers.delete('access-control-allow-origin');
    headers.delete('access-control-allow-credentials');
  }
  // no-origin: leave downstream headers untouched; CORS does not apply.
}

/**
 * Gate run before routing `/api/*`. Returns a response when the
 * request is a CORS preflight or a cross-origin request that must be
 * refused (CSRF/CSWSH); null when routing should proceed.
 */
/**
 * OAuth public-client endpoints (database.md §22): registration,
 * token and revocation carry no session cookie — the code/refresh
 * secret in the body is the credential — so browser MCP clients on
 * any origin may call them, like the discovery documents. The
 * authorize endpoint is NOT exempt: consent is credentialed and
 * keeps the exact-origin CSRF gate.
 */
const OAUTH_PUBLIC_PATHS = new Set([
  '/api/oauth/register',
  '/api/oauth/token',
  '/api/oauth/revoke',
]);

export function isOauthPublicPath(pathname: string): boolean {
  return OAUTH_PUBLIC_PATHS.has(pathname);
}

export function corsGate(request: Request, allowedOrigins: readonly string[]): Response | null {
  const { pathname } = new URL(request.url);
  if (isOauthPublicPath(pathname)) {
    if (isPreflight(request)) {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'POST, OPTIONS',
          'access-control-allow-headers': 'content-type, authorization',
          'access-control-max-age': String(PREFLIGHT_MAX_AGE_SECONDS),
          vary: 'Origin',
        },
      });
    }
    return null;
  }
  if (!pathname.startsWith('/api/')) return null;
  const decision = classifyOrigin(request, allowedOrigins);

  if (isPreflight(request)) {
    if (decision === 'denied') {
      return Response.json(
        { error: 'origin not trusted; add it to TRUSTED_ORIGINS on this server' },
        { status: 403, headers: { vary: 'Origin' } },
      );
    }
    const headers = new Headers();
    setCorsHeaders(request, headers, allowedOrigins);
    headers.set('access-control-allow-methods', ALLOWED_METHODS);
    const requested = (request.headers.get('access-control-request-headers') ?? '')
      .split(',')
      .map((header) => header.trim().toLowerCase())
      .filter((header) => ALLOWED_REQUEST_HEADERS.has(header));
    if (requested.length > 0) {
      headers.set('access-control-allow-headers', requested.join(', '));
    }
    // Chrome Private Network Access: a public/tailnet client origin
    // calling a loopback/LAN server preflights with this header and
    // needs the explicit opt-in, granted only to trusted origins.
    if (request.headers.get('access-control-request-private-network') === 'true') {
      headers.set('access-control-allow-private-network', 'true');
    }
    headers.set('access-control-max-age', String(PREFLIGHT_MAX_AGE_SECONDS));
    appendVary(headers, 'Access-Control-Request-Headers');
    appendVary(headers, 'Access-Control-Request-Private-Network');
    return new Response(null, { status: 204, headers });
  }

  if (
    decision === 'denied' &&
    pathname !== '/api/health' &&
    (MUTATING_METHODS.has(request.method) || isCredentialedStream(request, pathname))
  ) {
    return Response.json(
      { error: 'origin not trusted; add it to TRUSTED_ORIGINS on this server' },
      { status: 403, headers: { vary: 'Origin' } },
    );
  }
  return null;
}

/**
 * Decorate a routed `/api/*` response with CORS headers for the
 * request's origin. Streaming bodies pass through untouched (headers
 * are cloned, the body stream is shared).
 */
export function withCorsHeaders(
  request: Request,
  response: Response,
  allowedOrigins: readonly string[],
): Response {
  const { pathname } = new URL(request.url);
  if (isOauthPublicPath(pathname)) {
    const headers = new Headers(response.headers);
    headers.set('access-control-allow-origin', '*');
    headers.delete('access-control-allow-credentials');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  if (!pathname.startsWith('/api/') || pathname === '/api/health') return response;
  if (!request.headers.has('origin')) return response;
  const headers = new Headers(response.headers);
  setCorsHeaders(request, headers, allowedOrigins);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
