import { api } from './set-api';
import { requestClosePanelById } from './request-close-panel-by-id';

export function closeActivePanel() {
  const active = api?.activePanel;
  if (!active) return;
  void requestClosePanelById(active.id);
}
