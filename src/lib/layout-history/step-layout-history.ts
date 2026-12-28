import type { LayoutHistory } from './layout-history-types';

/** Move the cursor one step; null when there is nowhere to step. */
export function stepLayoutHistory(
  history: LayoutHistory,
  direction: -1 | 1,
): { history: LayoutHistory; blobJson: string } | null {
  const index = history.index + direction;
  const entry = history.entries[index];
  if (!entry) return null;
  return { history: { entries: history.entries, index }, blobJson: entry.blobJson };
}
