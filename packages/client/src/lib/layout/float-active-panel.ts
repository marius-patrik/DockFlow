import { floatGeometry } from './float-geometry';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

export function floatActivePanel() {
  if (!api?.activePanel) return;
  if (api.activePanel.api.location.type === 'floating') return;
  api.addFloatingGroup(api.activePanel, floatGeometry(api.activePanel.group));
  syncStore();
  saveLayout();
}
