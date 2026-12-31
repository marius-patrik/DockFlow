import type { PanelHistory } from './panel-history';

/** Move the cursor; returns the panel to activate, or null at the ends. */
export function navigatePanelHistory(
  history: PanelHistory,
  direction: -1 | 1,
): { history: PanelHistory; panelId: string | null } {
  const index = history.index + direction;
  if (index < 0 || index >= history.entries.length) return { history, panelId: null };
  return { history: { entries: history.entries, index }, panelId: history.entries[index] ?? null };
}
