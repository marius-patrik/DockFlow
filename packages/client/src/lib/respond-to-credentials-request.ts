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
