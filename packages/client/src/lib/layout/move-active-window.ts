import { moveWindowRect } from '@/lib/window-manager/move-window-rect';
import type { Direction } from '@/lib/window-manager/window-types';
import { applyStackingOrder } from './apply-stacking-order';
import { groupRect } from './group-rect';
import { schedulePersist } from './schedule-persist';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';

/** Move the active floating window by keyboard (clamped on-screen). */
export function moveActiveWindow(direction: Direction, step = 48): boolean {
  const panel = api?.activePanel;
  if (!api || !panel || panel.api.location.type !== 'floating') return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  const next = moveWindowRect(rect, direction, step, viewportRect());
  api.addFloatingGroup(panel, next);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: next },
  });
  applyStackingOrder();
  syncStore();
  schedulePersist();
  return true;
}
