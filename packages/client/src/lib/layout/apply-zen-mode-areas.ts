import { areaGroup } from './area-group';
import type { EdgeAreaId } from './core';
import { panelArea, sidebarArea } from './edge-areas';
import { ensureAreaGroup } from './ensure-area-group';
import { groupPosition } from './group-position';
import { isSecondaryAreaEnabled } from './is-secondary-area-enabled';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

let zenAreaSnapshot: Record<EdgeAreaId, boolean> | null = null;

/**
 * Zen mode hides both edge areas and restores their previous open
 * intent on exit (general shell behaviour, every profile). Tabs are
 * retained; only visibility changes, like toggling each area off/on.
 */
export function applyZenModeAreas(zen: boolean) {
  if (!api) return;
  if (zen) {
    zenAreaSnapshot = { panel: panelArea.wantedOpen, sidebar: sidebarArea.wantedOpen };
    for (const area of [panelArea, sidebarArea]) {
      area.wantedOpen = false;
      const group = areaGroup(area);
      const position = group ? groupPosition(group) : null;
      if (group && position && api.isEdgeGroupVisible(position)) {
        if (group.api.isMaximized()) group.api.exitMaximized();
        api.setEdgeGroupVisible(position, false);
      }
    }
  } else if (zenAreaSnapshot) {
    for (const area of [panelArea, sidebarArea]) {
      if (!zenAreaSnapshot[area.id] || !isSecondaryAreaEnabled(area.id)) continue;
      area.wantedOpen = true;
      const group = ensureAreaGroup(area, area.storeLocation());
      if (group) {
        api.setEdgeGroupVisible(area.storeLocation(), true);
        group.api.expand();
      }
    }
    zenAreaSnapshot = null;
  }
  syncStore();
  saveLayout();
}
