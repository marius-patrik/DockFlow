/**
 * Registry of live Browser-panel iframes — the source-binding anchor for
 * every page→shell bridge. A message counts as coming from a proxied
 * page only when its `event.source` is one of these windows, and the
 * panel-known navigated URL registered here is the authoritative page
 * identity (payload url/origin/host fields are advisory).
 * Contract: .agents/notes/requirements/browser-keychain-trust-boundary.md
 */

export interface RegisteredBrowserFrame {
  tabId: string;
  iframe: HTMLIFrameElement;
  /** Panel-known current navigated URL (authoritative page identity). */
  url: string;
}

export const frames = new Map<string, { iframe: HTMLIFrameElement; getUrl: () => string }>();
