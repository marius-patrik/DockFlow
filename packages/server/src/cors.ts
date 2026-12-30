import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/**
 * CORS + CSRF origin policy for the remote-client host shell
 * (.agents/plans/remote-server-login.md): the client may be served from a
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

export const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Headers the auth/tRPC/agent clients actually send cross-origin. */
export const ALLOWED_REQUEST_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'range',
  'x-requested-with',
  // tRPC client marker + Better Auth client fetch options.
  'x-trpc-source',
  'x-skip-oauth-proxy',
]);

export const ALLOWED_METHODS = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS';

/** Response headers cross-origin media/download code needs to read. */
export const EXPOSED_HEADERS = 'accept-ranges, content-disposition, content-length, content-range';

export const PREFLIGHT_MAX_AGE_SECONDS = 600;

export type OriginDecision = 'no-origin' | 'same-origin' | 'allowed' | 'denied';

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
