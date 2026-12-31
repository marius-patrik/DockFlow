import { areaGroup } from './area-group';
import { panelArea, sidebarArea } from './edge-areas';
import { groupPosition } from './group-position';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setApplying } from './set-applying';
import { setLastOpenTarget } from './set-last-open-target';
import { syncStore } from './sync-store';

/** Reset = back to the empty workspace (the default layout). */
export function resetLayout() {
  if (!api) return;
  panelArea.wantedOpen = false;
  sidebarArea.wantedOpen = false;
  setLastOpenTarget(null);
  setApplying(true);
  try {
    api.clear();
    // clear() keeps the edge groups registered (empty); hide them too.
    for (const area of [panelArea, sidebarArea]) {
      const group = areaGroup(area);
      const position = group ? groupPosition(group) : null;
      if (position) api.setEdgeGroupVisible(position, false);
    }
  } finally {
    setApplying(false);
  }
  syncStore();
  saveLayout();
}
