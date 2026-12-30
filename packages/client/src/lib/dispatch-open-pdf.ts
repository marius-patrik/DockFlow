/** PDF handoff to the PDF panel (it listens for this CustomEvent). */
export function dispatchOpenPdf(url: string): void {
  window.dispatchEvent(new CustomEvent('dockflow:open-pdf', { detail: { url } }));
}
