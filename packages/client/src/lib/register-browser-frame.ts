import { frames } from './browser-frame-registry';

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
