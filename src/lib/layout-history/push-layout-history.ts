import {
  LAYOUT_HISTORY_COALESCE_MS,
  LAYOUT_HISTORY_MAX,
  type LayoutHistory,
} from './layout-history-types';

/**
 * Record one arrangement. Identical to the current step is a no-op
 * (restores and save echoes); a burst within the coalesce window
 * replaces the current step instead of flooding the ring; recording
 * after stepping back truncates the forward branch, like undo.
 */
export function pushLayoutHistory(
  history: LayoutHistory,
  blobJson: string,
  now: number,
): LayoutHistory {
  const current = history.entries[history.index];
  if (current?.blobJson === blobJson) return history;
  const entries = history.entries.slice(0, history.index + 1);
  const last = entries[entries.length - 1];
  if (last && now - last.at < LAYOUT_HISTORY_COALESCE_MS && entries.length > 1) {
    entries[entries.length - 1] = { blobJson, at: now };
  } else {
    entries.push({ blobJson, at: now });
  }
  const trimmed = entries.slice(-LAYOUT_HISTORY_MAX);
  return { entries: trimmed, index: trimmed.length - 1 };
}
