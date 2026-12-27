/**
 * Bridge between the Browser panel (parent) and proxied documents
 * (public/scramjet/inject.js). Also the keychain agent's integration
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
 *   Page replies {type:'dockflow-browser:command-result', id, command, result}.
 *
 * Page -> panel:
 *   {type:'dockflow-browser:event', event, ...}
 *   events: ready | navigate {url,title} | load | popup {url} |
 *           pdf {url} | download {url,filename?} | error {message} |
 *           extension {present,version} |
 *           autofill-opportunity {url,origin,fields} |
 *           context-menu {x,y,selection,editable,readOnly,sensitive,linkUrl,imageUrl,url} |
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

export interface AutofillField {
  selector?: string;
  autocomplete?: string;
  name?: string;
  type?: string;
  value: string;
}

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
  | {
      event: 'credentials-request';
      id: string;
      operation: 'get' | 'create' | 'store';
      url: string;
      origin: string;
      options: Record<string, unknown>;
    };

let commandCounter = 0;
const pendingCommands = new Map<
  string,
  { resolve: (result: unknown) => void; timer: ReturnType<typeof setTimeout> }
>();
let listenerInstalled = false;

function ensureResultListener() {
  if (listenerInstalled) return;
  listenerInstalled = true;
  window.addEventListener('message', (event) => {
    const data = event.data as { type?: string; id?: string; result?: unknown } | null;
    if (!data || data.type !== 'dockflow-browser:command-result' || !data.id) return;
    const pending = pendingCommands.get(data.id);
    if (pending) {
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
  payload: Record<string, unknown> = {},
  timeoutMs = 5000,
): Promise<T | null> {
  ensureResultListener();
  const target = iframe?.contentWindow;
  if (!target) return Promise.resolve(null);
  const id = `cmd-${++commandCounter}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingCommands.delete(id);
      resolve(null);
    }, timeoutMs);
    pendingCommands.set(id, { resolve: resolve as (result: unknown) => void, timer });
    target.postMessage({ type: 'dockflow-browser:command', id, command, payload }, '*');
  });
}

export function autofillBrowserPage(
  iframe: HTMLIFrameElement | null,
  fields: AutofillField[],
): Promise<{ filled: number } | null> {
  return sendBrowserCommand(iframe, 'autofill', { fields });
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
  outcome: { result?: unknown; error?: { name: string; message: string } },
): void {
  iframe?.contentWindow?.postMessage(
    { type: 'dockflow-browser:credentials-response', id, ...outcome },
    '*',
  );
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
    if (iframe && message.source !== iframe.contentWindow) return;
    const data = message.data as { type?: string; event?: string } | null;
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
  const extension = (window as { __dockflowExtension?: { version?: string } }).__dockflowExtension;
  return { present: Boolean(extension), version: extension?.version ?? null };
}
