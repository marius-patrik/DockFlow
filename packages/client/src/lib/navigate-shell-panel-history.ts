import { navigatePanelHistory } from './navigate-panel-history';
import { panelHistoryState } from './panel-history';

export function navigateShellPanelHistory(direction: -1 | 1): string | null {
  const result = navigatePanelHistory(panelHistoryState.shellHistory, direction);
  if (!result.panelId) return null;
  panelHistoryState.shellHistory = result.history;
  panelHistoryState.navigating = true;
  return result.panelId;
}
