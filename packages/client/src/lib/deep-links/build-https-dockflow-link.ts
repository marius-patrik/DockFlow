import { encodeDeepLinkQuery } from './encode-deep-link-query';

/**
 * Build the HTTPS spelling of a deep link against the current host
 * (PLAN row 50): `https://<host>/link/<path>?<input>`. The origin is
 * the caller's serving origin, never hardcoded, so the same action
 * link works on localhost, tailnet and any future public origin; the
 * scheme spelling (buildDockflowLink) carries no host at all.
 */
export function buildHttpsDockflowLink(
  origin: string,
  path: string,
  input: Record<string, unknown> = {},
): string {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error(`Link origin "${origin}" is not a valid origin`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`Link origin "${origin}" must be http(s)`);
  }
  const query = encodeDeepLinkQuery(path, input);
  return `${url.origin}/link/${path}${query ? `?${query}` : ''}`;
}
