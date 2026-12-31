import { clampWindowRect } from '@/lib/window-manager/clamp-window-rect';
import { applyStackingOrder } from './apply-stacking-order';
import { floatGeometry } from './float-geometry';
import { floatGroup } from './float-group';
import { rememberFloatGeometry } from './remember-float-geometry';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';

/** Tile ⇄ float toggle preserving the other mode's geometry. */
export function toggleFloatPanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  if (panel.api.location.type === 'floating') {
    rememberFloatGeometry(id);
    const target =
      api.groups.find(
        (group) => group.api.location.type === 'grid' && group.id !== panel.group.id,
      ) ?? api.addGroup();
    panel.api.moveTo({ group: target });
    panel.api.setActive();
  } else {
    const remembered = windowsMeta.floatGeometry[id];
    const geometry = remembered
      ? clampWindowRect(remembered, viewportRect())
      : floatGeometry(panel.group);
    if (panel.api.location.type === 'edge') {
      floatGroup(panel.group);
      const floated = api.getPanel(id);
      if (floated && remembered) {
        api.addFloatingGroup(floated, {
          x: geometry.x,
          y: geometry.y,
          width: geometry.width,
          height: geometry.height,
        });
      }
    } else {
      api.addFloatingGroup(panel, {
        x: geometry.x,
        y: geometry.y,
        width: geometry.width,
        height: geometry.height,
      });
    }
    panel.api.setActive();
    applyStackingOrder();
  }
  syncStore();
  saveLayout();
  return true;
}
