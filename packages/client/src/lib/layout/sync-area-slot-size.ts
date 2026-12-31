import { areaGroup } from './area-group';
import type { EdgeArea } from './edge-areas';
import { groupPosition } from './group-position';
import { groupSize } from './group-size';
import { api } from './set-api';

export function areaSlotSize(area: EdgeArea): number {
  if (!api) return 0;
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (!group || !position || !api.isEdgeGroupVisible(position)) return 0;
  return Math.round(groupSize(group, position));
}
