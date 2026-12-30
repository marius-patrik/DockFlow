import {
  type BrowserCommandPayload,
  pendingCommands,
} from '@dockflow/plugin-browser/functions/browser-bridge';

let listenerInstalled = false;

function ensureResultListener() {
  if (listenerInstalled) return;
  listenerInstalled = true;
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const data = event.data as { type?: string | undefined; id?: string; result?: unknown } | null;
    if (data?.type !== 'dockflow-browser:command-result' || !data.id) return;
    const pending = pendingCommands.get(data.id);
    // Source binding: only the exact iframe the command went to may answer.
    if (pending && event.source === pending.source) {
      clearTimeout(pending.timer);
      pendingCommands.delete(data.id);
      pending.resolve(data.result);
    }
  });
}

/** Send a bridge command to a proxied document; resolves with its result. */
export function sendBrowserCommand<T = unknown>(
  iframe: HTMLIFrameElement | null,
  command: string,
  payload: BrowserCommandPayload = {},
  timeoutMs = 5000,
): Promise<T | null> {
  ensureResultListener();
  if (!iframe?.contentWindow) return Promise.resolve(null);
  const id = `cmd-${crypto.randomUUID()}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingCommands.delete(id);
      resolve(null);
    }, timeoutMs);
    pendingCommands.set(id, {
      resolve: resolve as (result: unknown) => void,
      timer,
      source: iframe.contentWindow,
    });
    const message = { type: 'dockflow-browser:command', id, command, payload };
    // iframe.contentWindow.postMessage throws through scramjet's window
    // proxy ("Cannot read properties of undefined (reading 'url')"), so
    // dispatch on the same-origin document; inject.js listens for both.
    try {
      const doc = iframe.contentDocument;
      const view = doc?.defaultView;
      if (!doc || !view) throw new Error('no document');
      doc.dispatchEvent(new view.CustomEvent('dockflow-browser:command', { detail: message }));
    } catch {
      try {
        iframe.contentWindow?.postMessage(message, window.location.origin);
      } catch {
        clearTimeout(timer);
        pendingCommands.delete(id);
        resolve(null);
      }
    }
  });
}
