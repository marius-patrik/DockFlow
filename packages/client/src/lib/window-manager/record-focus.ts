import { FOCUS_HISTORY_CAP, type FocusHistory } from './focus-policy';

/** Record a focus change; re-focusing the current entry is a no-op,
 * a new focus truncates any forward branch (browser-history rules). */
export function recordFocus(history: FocusHistory, panelId: string): FocusHistory {
  if (!panelId || history.entries[history.index] === panelId) return history;
  const entries = [...history.entries.slice(0, history.index + 1), panelId].slice(
    -FOCUS_HISTORY_CAP,
  );
  return { entries, index: entries.length - 1 };
}
