/**
 * Browser panel URL helpers: omnibox normalisation, search engines, and
 * the scramjet proxy prefix/codec. One function per file in
 * `browser-url/`; this barrel re-exports the same public API.
 */
export { browserCodecDecode } from '@dockflow/plugin-browser/functions/browser-url/browser-codec-decode';
export { browserCodecEncode } from '@dockflow/plugin-browser/functions/browser-url/browser-codec-encode';
export {
  BROWSER_SW_PATH,
  BROWSER_SW_SCOPE,
} from '@dockflow/plugin-browser/functions/browser-url/browser-constants';
export type { BrowserProfile } from '@dockflow/plugin-browser/functions/browser-url/browser-profile';
export { displayUrl } from '@dockflow/plugin-browser/functions/browser-url/display-url';
export { faviconUrlFor } from '@dockflow/plugin-browser/functions/browser-url/favicon-url-for';
export { hostnameOf } from '@dockflow/plugin-browser/functions/browser-url/hostname-of';
export { isPdfUrl } from '@dockflow/plugin-browser/functions/browser-url/is-pdf-url';
export { normalizeOmniboxInput } from '@dockflow/plugin-browser/functions/browser-url/normalize-omnibox-input';
export { proxiedUrl } from '@dockflow/plugin-browser/functions/browser-url/proxied-url';
export { searchUrl } from '@dockflow/plugin-browser/functions/browser-url/search-url';
export { siteIdentity } from '@dockflow/plugin-browser/functions/browser-url/site-identity';
export { unproxiedUrl } from '@dockflow/plugin-browser/functions/browser-url/unproxied-url';
