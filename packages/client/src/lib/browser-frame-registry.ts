import {
  frames,
  type RegisteredBrowserFrame,
} from '@dockflow/plugin-browser/functions/browser-frame-registry';

/**
 * Registry of live Browser-panel iframes — the source-binding anchor for
 * every page→shell bridge. A message counts as coming from a proxied
 * page only when its `event.source` is one of these windows, and the
 * panel-known navigated URL registered here is the authoritative page
 * identity (payload url/origin/host fields are advisory).
 * Contract: .agents/requirements/browser-keychain-trust-boundary.md
 *
 * The `frames` map itself lives in the browser plugin
 * (`@dockflow/plugin-browser/functions/browser-frame-registry`) so the
 * plugin panel and the client panel register into one registry; this
 * module re-exports it and owns the register/find helpers the client
 * host wires into the keychain bridge.
 */
export { frames, type RegisteredBrowserFrame };

/** Register (or refresh) a Browser panel's iframe. Returns an unregister. */
export function registerBrowserFrame(
  tabId: string,
  iframe: HTMLIFrameElement,
  getUrl: () => string,
): () => void {
  frames.set(tabId, { iframe, getUrl });
  return () => {
    if (frames.get(tabId)?.iframe === iframe) frames.delete(tabId);
  };
}

/** Resolve a MessageEvent source to its registered frame, or null. */
export function findBrowserFrameBySource(
  source: MessageEventSource | null,
): RegisteredBrowserFrame | null {
  if (!source) return null;
  for (const [tabId, entry] of frames) {
    if (entry.iframe.contentWindow === source) {
      return { tabId, iframe: entry.iframe, url: entry.getUrl() };
    }
  }
  return null;
}

/** Resolve a relayed iframe element to its registered frame, or null. */
export function findBrowserFrameByIframe(
  iframe: HTMLIFrameElement | null | undefined,
): RegisteredBrowserFrame | null {
  if (!iframe) return null;
  for (const [tabId, entry] of frames) {
    if (entry.iframe === iframe) return { tabId, iframe, url: entry.getUrl() };
  }
  return null;
}
