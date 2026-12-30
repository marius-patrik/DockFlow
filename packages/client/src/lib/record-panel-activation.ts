import { PANEL_HISTORY_CAP, type PanelHistory } from './panel-history';

/** Record an activation; a fresh activation truncates forward entries. */
export function recordPanelActivation(history: PanelHistory, panelId: string | null): PanelHistory {
  if (!panelId || history.entries[history.index] === panelId) return history;
  const entries = [...history.entries.slice(0, history.index + 1), panelId].slice(
    -PANEL_HISTORY_CAP,
  );
  return { entries, index: entries.length - 1 };
}
