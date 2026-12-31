/**
 * Registry of live Browser-panel iframes — the source-binding anchor for
 * every page→shell bridge. The single shared registry lives in the
 * client shell (`@/lib/browser-frame-registry`), whose bridge handlers
 * resolve message sources against it; this plugin entry re-exports that
 * registry so the panel registers into the same map the bridges read,
 * never a plugin-local copy.
 * Contract: .agents/notes/requirements/browser-keychain-trust-boundary.md
 */
export {
  findBrowserFrameByIframe,
  findBrowserFrameBySource,
  frames,
  type RegisteredBrowserFrame,
  registerBrowserFrame,
} from '@dockflow/lib/browser-frame-registry';
