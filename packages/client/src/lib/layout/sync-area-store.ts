import { areaGroup } from './area-group';
import type { EdgeArea } from './edge-areas';
import { groupPosition } from './group-position';
import { groupSize } from './group-size';
import { schedulePersist } from './schedule-persist';
import { api } from './set-api';
import { applying } from './set-applying';
import { syncStore } from './sync-store';

/** Mirror an edge area's state into the store (toggle icon/aria, empty
 * hint). Returns whether the area is open (visible + expanded). */
export function syncAreaStore(area: EdgeArea): boolean {
  if (!api) return false;
  const group = areaGroup(area);
  if (!group) {
    // Closed via the group's own close control (or never created):
    // intent is off, unless we are mid-move/load where absence is
    // transient.
    if (!area.moving && !applying) area.wantedOpen = false;
    if (area.storeOpen() || !area.storeEmpty()) {
      area.setStore({ open: false, empty: true });
    }
    return false;
  }
  const position = groupPosition(group);
  const open = position ? api.isEdgeGroupVisible(position) && !group.api.isCollapsed() : false;
  const size = position ? groupSize(group, position) : 0;
  const next = {
    open,
    empty: group.panels.length === 0,
    ...(position ? { location: position } : {}),
    // Keep the last expanded size while hidden/collapsed (slot is 0/strip).
    ...(open && size > 0 ? { size } : {}),
  };
  if (
    next.open !== area.storeOpen() ||
    next.empty !== area.storeEmpty() ||
    (next.location && next.location !== area.storeLocation()) ||
    (next.size !== undefined && Math.abs(next.size - area.storeSize()) > 1)
  ) {
    area.setStore(next);
  }
  // Emptied while open (last tab closed/dragged away): Dockview
  // auto-collapsed it; re-expand to the empty hint instead of a strip.
  if (area.wantedOpen && group.panels.length === 0 && group.api.isCollapsed()) {
    queueMicrotask(() => {
      const current = areaGroup(area);
      const pos = current ? groupPosition(current) : null;
      if (!api || !current || !pos || !area.wantedOpen) return;
      api.setEdgeGroupVisible(pos, true);
      current.api.expand();
      syncStore();
      schedulePersist();
    });
  }
  return open;
}
