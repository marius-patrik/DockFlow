import { adjacentDisplayZoneIndex } from '@/lib/window-manager/adjacent-display-zone-index';
import { displayZoneIndexForRect } from '@/lib/window-manager/display-zone-index-for-rect';
import { moveRectToDisplayZone } from '@/lib/window-manager/move-rect-to-display-zone';
import { applyStackingOrder } from './apply-stacking-order';
import { currentDisplayZoneRects } from './current-display-zone-rects';
import { groupRect } from './group-rect';
import { raiseFloatingWindow } from './raise-floating-window';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { snapPanelToDisplayZone } from './snap-panel-to-display-zone';
import { syncStore } from './sync-store';
import { placeFloatingGroup } from './workspaces-place-floating-group';

/**
 * Move the active floating window to the next/previous display zone,
 * preserving relative position/size. Tiled windows snap-float into
 * the adjacent zone from the zone their centre sits in.
 */
export function moveActivePanelToAdjacentDisplayZone(delta: -1 | 1): boolean {
  const panel = api?.activePanel;
  if (!api || !panel) return false;
  const zones = currentDisplayZoneRects();
  const rect = groupRect(panel.group);
  if (!rect) return false;
  const current = displayZoneIndexForRect(zones, rect);
  const target = adjacentDisplayZoneIndex(zones.length, current, delta);
  if (target < 0) return false;
  if (panel.api.location.type !== 'floating') {
    return snapPanelToDisplayZone(panel.id, target);
  }
  const next = moveRectToDisplayZone(rect, zones[current]!, zones[target]!);
  placeFloatingGroup(panel.group, next);
  panel.api.setActive();
  raiseFloatingWindow(panel.id);
  applyStackingOrder();
  syncStore();
  saveLayout();
  return true;
}
