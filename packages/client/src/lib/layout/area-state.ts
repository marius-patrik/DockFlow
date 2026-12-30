import { areaGroup } from './area-group';
import type { EdgeArea } from './edge-areas';
import { groupPosition } from './group-position';
import { api } from './set-api';

/** Edge area state: 'open' (visible+expanded), 'collapsed' (strip
 * visible), 'hidden' (toggled off / no group). See open-target doc. */
export function areaState(area: EdgeArea): 'open' | 'collapsed' | 'hidden' {
  if (!api) return 'hidden';
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (!group || !position || !api.isEdgeGroupVisible(position)) return 'hidden';
  return group.api.isCollapsed() ? 'collapsed' : 'open';
}
