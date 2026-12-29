/**
 * Browser panel URL helpers: omnibox normalisation, search engines, and
 * the scramjet proxy prefix/codec. One function per file in
 * `browser-url/`; this barrel re-exports the same public API.
 */
export { browserCodecDecode } from './browser-url/browser-codec-decode';
export { browserCodecEncode } from './browser-url/browser-codec-encode';
export {
  BROWSER_SW_PATH,
  BROWSER_SW_SCOPE,
} from './browser-url/browser-constants';
export type { BrowserProfile } from './browser-url/browser-profile';
export { displayUrl } from './browser-url/display-url';
export { faviconUrlFor } from './browser-url/favicon-url-for';
export { hostnameOf } from './browser-url/hostname-of';
export { isPdfUrl } from './browser-url/is-pdf-url';
export { normalizeOmniboxInput } from './browser-url/normalize-omnibox-input';
export { proxiedUrl } from './browser-url/proxied-url';
export { searchUrl } from './browser-url/search-url';
export {
  type SiteIdentity,
  type SiteIdentityKind,
  siteIdentity,
} from './browser-url/site-identity';
export { unproxiedUrl } from './browser-url/unproxied-url';
