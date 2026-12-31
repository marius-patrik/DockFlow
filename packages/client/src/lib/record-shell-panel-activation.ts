import { panelHistoryState } from './panel-history';
import { recordPanelActivation } from './record-panel-activation';

export function recordShellPanelActivation(panelId: string | null): void {
  if (panelHistoryState.navigating) {
    panelHistoryState.navigating = false;
    return;
  }
  panelHistoryState.shellHistory = recordPanelActivation(panelHistoryState.shellHistory, panelId);
}
