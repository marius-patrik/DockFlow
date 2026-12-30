import { areaGroup } from './area-group';
import { areaState } from './area-state';
import { clampEdgeSize } from './clamp-edge-size';
import { sidebarArea } from './edge-areas';
import { saveLayout } from './save-layout';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Apply the secondary sidebar width live to the tab area (setting change):
 * resizes the group when it exists and is open; otherwise the width
 * is the initial size on first open (see sidebarArea.defaultSize). */
export function setSecondarySidebarWidth(width: number) {
  if (!api || !Number.isFinite(width)) return;
  const group = areaGroup(sidebarArea);
  if (!group || areaState(sidebarArea) !== 'open') return;
  group.api.setSize({ width: clampEdgeSize(width) });
  syncStore();
  saveLayout();
}
