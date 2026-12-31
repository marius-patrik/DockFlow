/**
 * Redirect URI policy for OAuth clients (database.md §22): HTTPS
 * anywhere, plain HTTP only on loopback (native MCP clients listen
 * on 127.0.0.1), never a fragment, never embedded credentials.
 * Fail-closed: anything unparseable is refused by name.
 */
export function validateRedirectUri(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`redirect_uri is not a valid URL: ${value}`);
  }
  if (url.hash) throw new Error('redirect_uri must not carry a fragment');
  if (url.username || url.password) {
    throw new Error('redirect_uri must not carry credentials');
  }
  const loopback =
    url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol === 'https:') return url.toString();
  if (url.protocol === 'http:' && loopback) return url.toString();
  throw new Error('redirect_uri must be https (http allowed only on loopback)');
}
