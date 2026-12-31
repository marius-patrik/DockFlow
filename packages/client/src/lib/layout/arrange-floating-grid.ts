import { floatingGridRects } from '@/lib/window-manager/floating-grid-rects';
import { applyStackingOrder } from './apply-stacking-order';
import { floatingGroups } from './floating-groups';
import { raiseFloatingWindow } from './raise-floating-window';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';
import { viewportRect } from './viewport-rect';
import { windowGap } from './window-gap';
import { placeFloatingGroup } from './workspaces-place-floating-group';

/** Arrange floating windows in a grid filling the viewport. */
export function arrangeFloatingGrid(): boolean {
  const groups = floatingGroups().filter(
    (group) =>
      !group.panels.some((panel) =>
        windowsMeta.minimized.some((entry) => entry.panelId === panel.id),
      ),
  );
  if (groups.length === 0) return false;
  const rects = floatingGridRects(groups.length, viewportRect(), Math.max(8, windowGap()));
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
