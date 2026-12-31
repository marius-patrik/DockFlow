import { areaGroup } from './area-group';
import type { EdgeArea } from './edge-areas';
import { groupPosition } from './group-position';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/**
 * Close an edge area for good (its tab-bar X): every tab in it is
 * closed and the edge group collapses + hides, persisted as closed.
 * Dockview's group api.close() cannot do this — removeGroup early-
 * returns for edge groups, so the X was a no-op there. Intent is
 * cleared BEFORE closing panels, otherwise syncAreaStore would
 * re-expand the emptied group to its empty hint. Reopening (toggle /
 * openPanelIn*) reveals the same group, empty, at its last size; the
 * location/size meta in the blob is untouched.
 */
export function closeArea(area: EdgeArea) {
  if (!api) return;
  area.wantedOpen = false;
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (group && position) {
    if (group.api.isMaximized()) group.api.exitMaximized();
    for (const panel of [...group.panels]) panel.api.close();
    // Re-resolve: closing the last tab auto-collapses the group, and
    // the group object may have been re-registered during the closes.
    const current = areaGroup(area);
    const currentPosition = current ? groupPosition(current) : null;
    if (current && currentPosition) {
      current.api.collapse();
      api.setEdgeGroupVisible(currentPosition, false);
    }
  }
  syncStore();
  saveLayout();
}
