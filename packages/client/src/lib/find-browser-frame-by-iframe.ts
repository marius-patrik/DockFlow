import { frames, type RegisteredBrowserFrame } from './browser-frame-registry';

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
