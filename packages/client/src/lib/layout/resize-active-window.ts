import { resizeWindowRect } from '@/lib/window-manager/resize-window-rect';
import type { Direction } from '@/lib/window-manager/window-types';
import { applyStackingOrder } from './apply-stacking-order';
import { groupRect } from './group-rect';
import { schedulePersist } from './schedule-persist';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';

/** Grow/shrink the active window: tiled split, or floating rect. */
export function resizeActiveWindow(direction: Direction, step = 48): boolean {
  const panel = api?.activePanel;
  if (!api || !panel) return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  if (panel.api.location.type === 'floating') {
    const next = resizeWindowRect(rect, direction, step, viewportRect());
    api.addFloatingGroup(panel, next);
    setWindowsMeta({
      ...windowsMeta,
      floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: next },
    });
    applyStackingOrder();
  } else {
    const horizontal = direction === 'left' || direction === 'right';
    const sign = direction === 'right' || direction === 'down' ? 1 : -1;
    panel.group.api.setSize(
      horizontal
        ? { width: Math.max(160, rect.width + sign * step) }
        : { height: Math.max(120, rect.height + sign * step) },
    );
  }
  syncStore();
  schedulePersist();
  return true;
}
