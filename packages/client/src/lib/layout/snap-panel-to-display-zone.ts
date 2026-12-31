import { applyStackingOrder } from './apply-stacking-order';
import { currentDisplayZoneRects } from './current-display-zone-rects';
import { floatGroup } from './float-group';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

/** Snap a window to display zone `index`; tiled windows float first. */
export function snapPanelToDisplayZone(id: string, index: number): boolean {
  const panel = api?.getPanel(id);
  const rect = currentDisplayZoneRects()[index];
  if (!api || !panel || !rect) return false;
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
