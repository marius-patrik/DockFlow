import type { BrowserPageEvent } from '@dockflow/plugin-browser/functions/browser-bridge';

/**
 * Subscribe to bridge events from one iframe (matched by source window).
 * Returns an unsubscribe function.
 */
export function onBrowserPageEvent(
  iframe: HTMLIFrameElement | null,
  handler: (event: BrowserPageEvent) => void,
): () => void {
  const listener = (message: MessageEvent) => {
    if (message.origin !== window.location.origin) return;
    if (iframe && message.source !== iframe.contentWindow) return;
    const data = message.data as { type?: string | undefined; event?: string } | null;
    if (!data) return;
    // SW-generated interstitial pages use flat types.
    if (data.type === 'dockflow-browser:pdf') {
      handler({ event: 'pdf', url: (data as { url: string }).url });
      return;
    }
    if (data.type === 'dockflow-browser:error') {
      handler({ event: 'error', message: (data as { message: string }).message });
      return;
    }
    if (data.type !== 'dockflow-browser:event' || !data.event) return;
    handler(data as unknown as BrowserPageEvent);
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
