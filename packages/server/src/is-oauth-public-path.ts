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
