import { areaGroup } from './area-group';
import type { DockGroup } from './core';
import type { EdgeArea } from './edge-areas';
import { groupPosition } from './group-position';
import { isSecondaryAreaEnabled } from './is-secondary-area-enabled';
import { api } from './set-api';

/** Show an edge area (visible + expanded) and record intent. */
export function revealArea(area: EdgeArea): DockGroup | undefined {
  if (!api || !isSecondaryAreaEnabled(area.id)) return undefined;
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (!group || !position) return undefined;
  area.wantedOpen = true;
  api.setEdgeGroupVisible(position, true);
  group.api.expand();
  return group;
}
