import { centreRect } from '@/lib/window-manager/centre-rect';
import { applyStackingOrder } from './apply-stacking-order';
import { groupRect } from './group-rect';
import { raiseFloatingWindow } from './raise-floating-window';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';
import { placeFloatingGroup } from './workspaces-place-floating-group';

/** Centre the active floating window in the viewport. */
export function centreActiveFloatingWindow(): boolean {
  const panel = api?.activePanel;
  if (!api || !panel || panel.api.location.type !== 'floating') return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  placeFloatingGroup(panel.group, centreRect(rect, viewportRect()));
  panel.api.setActive();
  raiseFloatingWindow(panel.id);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
