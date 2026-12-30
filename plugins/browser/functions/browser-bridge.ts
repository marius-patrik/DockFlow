/**
 * Bridge between the Browser panel (parent) and proxied documents
 * (packages/client/assets/scramjet/inject.js). Also the keychain agent's integration
 * surface — this file is the protocol contract.
 *
 * Panel -> page (iframe.contentWindow.postMessage):
 *   {type:'dockflow-browser:command', id, command, payload}
 *   commands:
 *     find {query, direction?}        -> {count, index}
 *     find-clear                      -> {count:0,index:-1}
 *     zoom {factor}                   -> {factor}
 *     eruda-toggle {source?}          -> {visible}
 *     autofill {fields: AutofillField[]} -> {filled}
 *     credentials-install {source?}   -> {installed}
 *     extension-check                 -> {present, version}
 *     collect-fields                  -> {fields, url}
 *     stop                            -> {stopped}
 *     clipboard-copy                  -> {text}
 *     clipboard-cut                   -> {text} (deletes selection)
 *     clipboard-paste {text}          -> {pasted}
 *     clipboard-select-all            -> {selected}
 *     keybindings-sync {bindings}     -> {synced}
 *   Page replies {type:'dockflow-browser:command-result', id, command, result}.
 *
 * Page -> panel:
 *   {type:'dockflow-browser:event', event, ...}
 *   events: ready | navigate {url,title} | load | popup {url} |
 *           pdf {url} | download {url,filename?} | error {message} |
 *           extension {present,version} |
 *           autofill-opportunity {url,origin,fields} |
 *           context-menu {x,y,selection,editable,readOnly,sensitive,linkUrl,imageUrl,url} |
 *           keybinding {binding,typing} |
 *           credentials-request {id,operation,url,origin,options}
 *
 * Keychain / WebAuthn: call installCredentialsOverride(iframe) once per
 * document (panel does it when browser.keychainAutofill is on). The
 * inject script then overrides navigator.credentials.get/create/store
 * for publicKey/password requests and forwards them as
 * 'credentials-request' events. The keychain agent listens (via
 * onBrowserPageEvent or its own message listener), performs the
 * authenticator ceremony, and answers with respondToCredentialsRequest.
 * ArrayBuffers in options are serialised as
 * {__dockflowArrayBuffer:number[]}; results must be serialisable the
 * same way (the page resolves with exactly what is posted back).
 * An optional `source` string is evaluated in the page first, for
 * keychain code that must run in-page.
 *
 * PDF handoff: panel dispatches
 *   window.dispatchEvent(new CustomEvent('dockflow:open-pdf',{detail:{url}}))
 * The PDF panel listens for that event.
 */

interface AutofillField {
  selector?: string;
  autocomplete?: string;
  name?: string | undefined;
  type?: string | undefined;
  value: string;
}

/** Bridge command payload; `fields` carries the autofill command's values. */
export type BrowserCommandPayload = Record<string, unknown> & { fields?: AutofillField[] };

export interface BrowserPageField {
  type: string;
  name: string;
  id: string;
  autocomplete: string;
  placeholder: string;
}

export type BrowserPageEvent =
  | { event: 'ready'; url: string; title: string; profile: string }
  | { event: 'navigate'; url: string; title: string }
  | { event: 'load'; url: string; title: string }
  | { event: 'popup'; url: string; target?: string }
  | { event: 'pdf'; url: string }
  | { event: 'download'; url: string; filename?: string }
  | { event: 'error'; message: string }
  | { event: 'extension'; present: boolean; version: string | null }
  | { event: 'autofill-opportunity'; url: string; origin: string; fields: BrowserPageField[] }
  | {
      event: 'context-menu';
      x: number;
      y: number;
      selection: string;
      editable: boolean;
      readOnly: boolean;
      sensitive: boolean;
      linkUrl: string;
      imageUrl: string;
      url: string;
    }
  | { event: 'keybinding'; binding: string; typing: boolean }
  | {
      event: 'credentials-request';
      id: string;
      operation: 'get' | 'create' | 'store';
      url: string;
      origin: string;
      options: Record<string, unknown>;
    };

export const pendingCommands = new Map<
  string,
  {
    resolve: (result: unknown) => void;
    timer: ReturnType<typeof setTimeout>;
    source: Window | null;
  }
>();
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

/**
 * Tell a proxied document which shell keybindings to forward to the panel
 * (keydowns inside the iframe never reach the parent, so Cmd+J etc. would
 * be dead while a page is focused). The page preventDefaults only synced
 * bindings and posts them back as 'keybinding' events.
 */
export function syncBrowserKeybindings(
  iframe: HTMLIFrameElement | null,
  bindings: string[],
): Promise<{ synced: number } | null> {
  return sendBrowserCommand(iframe, 'keybindings-sync', { bindings });
}

/** Install the navigator.credentials override in a proxied document. */
export function installCredentialsOverride(
  iframe: HTMLIFrameElement | null,
  source?: string,
): Promise<{ installed: boolean } | null> {
  return sendBrowserCommand(iframe, 'credentials-install', source ? { source } : {});
}

/** Answer a 'credentials-request' event from a proxied document. */
export function respondToCredentialsRequest(
  iframe: HTMLIFrameElement | null,
  id: string,
  outcome: { result?: unknown; error?: { name: string; message: string } | undefined },
): void {
  const message = { type: 'dockflow-browser:credentials-response', id, ...outcome };
  try {
    const doc = iframe?.contentDocument;
    const view = doc?.defaultView;
    if (!doc || !view) throw new Error('no document');
    doc.dispatchEvent(new view.CustomEvent('dockflow-browser:command', { detail: message }));
  } catch {
    try {
      iframe?.contentWindow?.postMessage(message, window.location.origin);
    } catch {
      /* page gone */
    }
  }
}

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

/** PDF handoff to the PDF panel (it listens for this CustomEvent). */
export function dispatchOpenPdf(url: string): void {
  window.dispatchEvent(new CustomEvent('dockflow:open-pdf', { detail: { url } }));
}

/** Extension detection stub: page global + shell global. */
export function detectDockflowExtension(): { present: boolean; version: string | null } {
  const extension = (window as { __dockflowExtension?: { version?: string | undefined } })
    .__dockflowExtension;
  return { present: Boolean(extension), version: extension?.version ?? null };
}
