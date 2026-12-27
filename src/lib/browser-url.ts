/**
 * Browser panel URL helpers: omnibox normalisation, search engines, and
 * the scramjet proxy prefix/codec shared by panel, service worker and
 * inject script (the plain-JS copies in public/scramjet/ must match).
 *
 * Proxied documents live under the service-worker scope:
 *   normal profile:  /scramjet/p/<codec-encoded url>
 *   private profile: /scramjet/pv/<codec-encoded url>
 * The SW is served from /scramjet/sw.js so its scope covers both prefixes
 * without a Service-Worker-Allowed header.
 */

export const BROWSER_SW_PATH = '/scramjet/sw.js';
export const BROWSER_SW_SCOPE = '/scramjet/';
export const BROWSER_PREFIX = '/scramjet/p/';
export const BROWSER_PRIVATE_PREFIX = '/scramjet/pv/';
export const BROWSER_ASSETS_PATH = '/api/browser/assets';
export const BROWSER_WISP_PATH = '/api/browser/wisp/';

export type BrowserProfile = 'normal' | 'private';

export function browserPrefix(profile: BrowserProfile): string {
  return profile === 'private' ? BROWSER_PRIVATE_PREFIX : BROWSER_PREFIX;
}

/** Codec handed to scramjet (interface.codecEncode/codecDecode). */
export function browserCodecEncode(url: string): string {
  return encodeURIComponent(url);
}

export function browserCodecDecode(encoded: string): string {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

/** Real URL -> same-origin proxied URL for the iframe. */
export function proxiedUrl(url: string, profile: BrowserProfile, origin = ''): string {
  return `${origin}${browserPrefix(profile)}${browserCodecEncode(url)}`;
}

/** Proxied URL (absolute or path) -> real URL, or null when not proxied. */
export function unproxiedUrl(url: string): { url: string; profile: BrowserProfile } | null {
  let pathname: string;
  let search = '';
  let hash = '';
  try {
    const parsed = new URL(url, 'http://dockflow.invalid');
    pathname = parsed.pathname;
    search = parsed.search;
    hash = parsed.hash;
  } catch {
    return null;
  }
  for (const profile of ['private', 'normal'] as const) {
    const prefix = browserPrefix(profile);
    if (pathname.startsWith(prefix)) {
      const decoded = browserCodecDecode(pathname.slice(prefix.length));
      // Scramjet may append its own query params ($rfp, $tf, …); only keep
      // them when they are not scramjet's $-prefixed control params.
      const kept = new URLSearchParams(search);
      for (const key of [...kept.keys()]) {
        if (key.startsWith('$')) kept.delete(key);
      }
      const suffix = `${kept.toString() ? `?${kept.toString()}` : ''}${hash}`;
      return {
        url:
          decoded +
          (decoded.includes('?') && suffix.startsWith('?') ? `&${suffix.slice(1)}` : suffix),
        profile,
      };
    }
  }
  return null;
}

export const SEARCH_ENGINES: Record<string, { label: string; template: string }> = {
  duckduckgo: { label: 'DuckDuckGo', template: 'https://duckduckgo.com/?q=%s' },
  google: { label: 'Google', template: 'https://www.google.com/search?q=%s' },
  bing: { label: 'Bing', template: 'https://www.bing.com/search?q=%s' },
  brave: { label: 'Brave', template: 'https://search.brave.com/search?q=%s' },
  startpage: { label: 'Startpage', template: 'https://www.startpage.com/sp/search?query=%s' },
  ecosia: { label: 'Ecosia', template: 'https://www.ecosia.org/search?q=%s' },
};

export function searchUrl(query: string, engine = 'duckduckgo'): string {
  const template = SEARCH_ENGINES[engine]?.template ?? SEARCH_ENGINES.duckduckgo.template;
  return template.replace('%s', encodeURIComponent(query));
}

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
  if (schemeMatch && KNOWN_SCHEMES.includes(`${schemeMatch[1].toLowerCase()}:`)) {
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

export function isPdfUrl(url: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(url).pathname);
  } catch {
    return /\.pdf($|[?#])/i.test(url);
  }
}

export function faviconUrlFor(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.origin}/favicon.ico`;
  } catch {
    return null;
  }
}

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Short display form for the omnibox when not editing. */
export function displayUrl(url: string): string {
  return url.replace(/^https:\/\//, '').replace(/\/$/, '');
}
