import type { DockGroup } from './core';
import { type EdgeArea, panelArea, sidebarArea } from './edge-areas';
import { isSidebarGroupId } from './edge-areas-is-sidebar-group-id';

export function areaOfGroup(group: DockGroup): EdgeArea | null {
  if (group.api.location.type !== 'edge') return null;
  return isSidebarGroupId(group.id) ? sidebarArea : panelArea;
}
