import { api } from './set-api';
import { syncStore } from './sync-store';

export function maximizeActivePanel() {
  if (!api?.activePanel) return;
  if (api.hasMaximizedGroup()) {
    api.exitMaximizedGroup();
  } else {
    api.maximizeGroup(api.activePanel);
  }
  syncStore();
}
