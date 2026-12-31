import { floatGeometry } from './float-geometry';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

export function floatPanelById(id: string, preferred?: { width: number; height: number }) {
  const panel = api?.getPanel(id);
  if (!panel || panel.api.location.type === 'floating') return;
  const geometry = floatGeometry(panel.group);
  if (preferred) {
    geometry.width = Math.min(preferred.width, window.innerWidth - 32);
    geometry.height = Math.min(preferred.height, window.innerHeight - 32);
    geometry.x = Math.min(geometry.x, window.innerWidth - geometry.width - 16);
    geometry.y = Math.min(geometry.y, window.innerHeight - geometry.height - 16);
  }
  api?.addFloatingGroup(panel, geometry);
  syncStore();
  saveLayout();
}
