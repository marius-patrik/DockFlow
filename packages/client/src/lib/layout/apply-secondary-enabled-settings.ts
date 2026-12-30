import { areaGroup } from './area-group';
import { panelArea, sidebarArea } from './edge-areas';
import { groupPosition } from './group-position';
import { isSecondaryAreaEnabled } from './is-secondary-area-enabled';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Hide a disabled area if it is open (setting/profile just turned off). */
export function applySecondaryEnabledSettings() {
  if (!api) return;
  for (const area of [panelArea, sidebarArea]) {
    if (isSecondaryAreaEnabled(area.id)) continue;
    area.wantedOpen = false;
    const group = areaGroup(area);
    const position = group ? groupPosition(group) : null;
    if (group && position && api.isEdgeGroupVisible(position)) {
      if (group.api.isMaximized()) group.api.exitMaximized();
      api.setEdgeGroupVisible(position, false);
    }
  }
  syncStore();
  saveLayout();
}
