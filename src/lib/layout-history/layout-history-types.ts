/**
 * Layout history (UX §12 "time machine"): a bounded ring of layout
 * blobs with a cursor, so workspace arrangements step back/forward.
 * Type-only file; behaviour lives in the sibling one-function files.
 */
export interface LayoutHistoryEntry {
  /** Canonical JSON of the layout blob. */
  blobJson: string;
  at: number;
}

export interface LayoutHistory {
  entries: LayoutHistoryEntry[];
  /** Index of the arrangement currently on screen. */
  index: number;
}

export const LAYOUT_HISTORY_MAX = 20;
/** Saves closer than this coalesce into one step (drag/resize bursts). */
export const LAYOUT_HISTORY_COALESCE_MS = 2000;
