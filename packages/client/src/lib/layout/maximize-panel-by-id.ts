import { api } from './set-api';
import { syncStore } from './sync-store';

export function maximizePanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel || !api) return;
  if (api.hasMaximizedGroup()) {
    api.exitMaximizedGroup();
  } else {
    panel.api.setActive();
    api.maximizeGroup(panel);
  }
  syncStore();
}
