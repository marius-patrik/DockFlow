import { searchUrl } from '@dockflow/plugin-browser/functions/browser-url/search-url';

const KNOWN_SCHEMES = ['http:', 'https:', 'about:', 'data:', 'blob:', 'view-source:'];

/**
 * Turn omnibox input into a navigable URL: explicit schemes pass through,
 * host-like input gets https:// (http:// for localhost/IPs), everything
 * else becomes a search. Returns null for empty input.
 */
export function normalizeOmniboxInput(input: string, engine = 'duckduckgo'): string | null {
  const value = input.trim();
  if (!value) return null;
  if (value === 'about:blank' || value === 'about:newtab') return value;
  const schemeMatch = /^([a-z][a-z0-9+.-]*):/i.exec(value);
  if (schemeMatch && KNOWN_SCHEMES.includes(`${(schemeMatch[1] ?? '').toLowerCase()}:`)) {
    return value;
  }
  // host[:port][/path] without spaces, with a dot or localhost/IP.
  const hostLike =
    !/\s/.test(value) &&
    (/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\])(:\d+)?([/?#].*)?$/i.test(value) ||
      /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(value));
  if (hostLike) {
    const isLocal = /^(localhost|\d{1,3}(\.\d{1,3}){3}|\[)/i.test(value);
    return `${isLocal ? 'http' : 'https'}://${value}`;
  }
  return searchUrl(value, engine);
}
