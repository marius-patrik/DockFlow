import type { FocusHistory } from './focus-policy';

/** Drop entries for closed panels, keeping the cursor on its entry. */
export function pruneFocusHistory(
  history: FocusHistory,
  exists: (panelId: string) => boolean,
): FocusHistory {
  const current = history.entries[history.index];
  const entries = history.entries.filter((entry) => exists(entry));
  if (entries.length === history.entries.length) return history;
  const index = current ? entries.lastIndexOf(current) : -1;
  return { entries, index: index >= 0 ? index : entries.length - 1 };
}
