import { cascadeRects } from '@/lib/window-manager/cascade-rects';
import { applyStackingOrder } from './apply-stacking-order';
import { floatingGroups } from './floating-groups';
import { groupRect } from './group-rect';
import { raiseFloatingWindow } from './raise-floating-window';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';
import { placeFloatingGroup } from './workspaces-place-floating-group';

/** Cascade every floating window diagonally; tiled peers untouched. */
export function cascadeFloatingWindows(): boolean {
  const groups = floatingGroups().filter(
    (group) =>
      !group.panels.some((panel) =>
        windowsMeta.minimized.some((entry) => entry.panelId === panel.id),
      ),
  );
  if (groups.length === 0) return false;
  const rects = cascadeRects(
    groups.map((group) => groupRect(group) ?? { x: 0, y: 0, width: 640, height: 480 }),
    viewportRect(),
  );
  groups.forEach((group, index) => {
    placeFloatingGroup(group, rects[index]!);
  });
  const activeId = api?.activePanel?.id;
  if (activeId) raiseFloatingWindow(activeId);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
