/**
 * Browser panel URL helpers: omnibox normalisation, search engines, and
 * the scramjet proxy prefix/codec. One function per file in
 * `browser-url/`; this barrel re-exports the same public API.
 */
export { browserCodecDecode } from './browser-url/browser-codec-decode';
export { browserCodecEncode } from './browser-url/browser-codec-encode';
export {
  BROWSER_PREFIX,
  BROWSER_PRIVATE_PREFIX,
  BROWSER_SW_PATH,
  BROWSER_SW_SCOPE,
} from './browser-url/browser-constants';
export { browserPrefix } from './browser-url/browser-prefix';
export type { BrowserProfile } from './browser-url/browser-profile';
export { displayUrl } from './browser-url/display-url';
export { faviconUrlFor } from './browser-url/favicon-url-for';
export { hostnameOf } from './browser-url/hostname-of';
export { isPdfUrl } from './browser-url/is-pdf-url';
export { normalizeOmniboxInput } from './browser-url/normalize-omnibox-input';
export { proxiedUrl } from './browser-url/proxied-url';
export { SEARCH_ENGINES } from './browser-url/search-engines';
export { searchUrl } from './browser-url/search-url';
export { unproxiedUrl } from './browser-url/unproxied-url';
