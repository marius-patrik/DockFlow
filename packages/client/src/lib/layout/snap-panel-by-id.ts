import { snapRect } from '@/lib/window-manager/snap-rect';
import type { SnapZone } from '@/lib/window-manager/window-types';
import { applyStackingOrder } from './apply-stacking-order';
import { floatGroup } from './float-group';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';
import { windowGap } from './window-gap';

/** Snap a window to a zone; tiled windows float first (peers). */
export function snapPanelById(id: string, zone: SnapZone): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const rect = snapRect(zone, viewportRect(), windowGap());
  if (panel.api.location.type === 'edge') floatGroup(panel.group);
  api.addFloatingGroup(panel, rect);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [id]: rect },
  });
  panel.api.setActive();
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
