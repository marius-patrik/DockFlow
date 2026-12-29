import { DEEP_LINK_MAX_INPUT_BYTES, DEEP_LINK_SECRET_PREFIXES } from './deep-link';

/**
 * Encode a deep-link action + input as a query string (PLAN row 50,
 * plan custom-links.md). Flat scalars ride as query parameters; every
 * non-scalar value (objects, arrays, null) rides together in one
 * `input=` base64url JSON parameter, UTF-8 safe, so a built link
 * round-trips through parseDockflowLink exactly. Secret prefixes and
 * malformed action paths are refused here, at build time, with the
 * same rules the parser enforces on open.
 */
export function encodeDeepLinkQuery(path: string, input: Record<string, unknown>): string {
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(path)) {
    throw new Error(`Link path "${path}" is not an action path`);
  }
  if (DEEP_LINK_SECRET_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    throw new Error(`"${path}" is never linkable`);
  }
  const params = new URLSearchParams();
  const nested: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      params.set(key, String(value));
    } else {
      nested[key] = value;
    }
  }
  if (Object.keys(nested).length > 0) {
    const bytes = new TextEncoder().encode(JSON.stringify(nested));
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (encoded.length > DEEP_LINK_MAX_INPUT_BYTES) {
      throw new Error(`Link input exceeds ${DEEP_LINK_MAX_INPUT_BYTES} bytes`);
    }
    params.set('input', encoded);
  }
  return params.toString();
}
