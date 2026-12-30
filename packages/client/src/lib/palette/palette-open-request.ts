/**
 * Open the command palette prefilled with a query, from anywhere
 * (tasks.run, editor.show-all-symbols): the request survives the
 * palette mounting later via sessionStorage, and reaches the mounted
 * shell/palette via a window event — same shape as the settings
 * field deep-link (`settings-field-request.ts`).
 */
export const PENDING_PALETTE_QUERY_KEY = 'dockflow.pendingPaletteQuery';
export const PALETTE_OPEN_EVENT = 'dockflow:palette-open';

export function requestPaletteOpen(query: string): void {
  try {
    sessionStorage.setItem(PENDING_PALETTE_QUERY_KEY, query);
  } catch {
    // Event below still covers the already-mounted case.
  }
  window.dispatchEvent(new CustomEvent(PALETTE_OPEN_EVENT, { detail: query }));
}
