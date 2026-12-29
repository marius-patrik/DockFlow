/**
 * Open the command palette prefilled with a query, from anywhere
 * (tasks.run, editor.show-all-symbols): the request survives the
 * palette mounting later via sessionStorage, and reaches the mounted
 * shell/palette via a window event — same shape as the settings
 * field deep-link (`settings-field-request.ts`).
 */
const STORAGE_KEY = 'dockflow.pendingPaletteQuery';
export const PALETTE_OPEN_EVENT = 'dockflow:palette-open';

export function requestPaletteOpen(query: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, query);
  } catch {
    // Event below still covers the already-mounted case.
  }
  window.dispatchEvent(new CustomEvent(PALETTE_OPEN_EVENT, { detail: query }));
}

export function consumePendingPaletteQuery(): string | null {
  try {
    const query = sessionStorage.getItem(STORAGE_KEY);
    if (query === null) return null;
    sessionStorage.removeItem(STORAGE_KEY);
    return query;
  } catch {
    // sessionStorage unavailable (private mode): no pending request to consume.
    return null;
  }
}
