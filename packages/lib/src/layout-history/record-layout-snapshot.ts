/**
 * "Time machine" layout history (UX checklist §12): a capped ring of
 * serialised layout blobs the user can step back/forward through.
 * Entries are opaque strings; identity is exact serialisation.
 */

export interface LayoutHistory {
  entries: string[];
  /** Index of the arrangement currently on screen. */
  index: number;
}

export const LAYOUT_HISTORY_KEY = 'dockflow-layout-history-v1';
export const LAYOUT_HISTORY_CAP = 20;

export const EMPTY_LAYOUT_HISTORY: LayoutHistory = { entries: [], index: -1 };

/**
 * Record a new arrangement. Consecutive duplicates collapse (saves fire
 * on every layout change, most of them no-ops for the arrangement);
 * recording after stepping back truncates the forward branch, exactly
 * like undo history; the ring keeps the newest `cap` arrangements.
 */
export function recordLayoutSnapshot(
  history: LayoutHistory,
  entry: string,
  cap: number = LAYOUT_HISTORY_CAP,
): LayoutHistory {
  if (!entry || history.entries[history.index] === entry) return history;
  const entries = [...history.entries.slice(0, history.index + 1), entry].slice(-cap);
  return { entries, index: entries.length - 1 };
}
