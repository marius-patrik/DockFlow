import { frames, type RegisteredBrowserFrame } from './browser-frame-registry';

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
