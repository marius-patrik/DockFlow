import { areaGroup } from './area-group';
import { areaOfGroup } from './area-of-group';
import { areaState } from './area-state';
import type { DockGroup } from './core';
import { EDGE_AREAS } from './edge-areas';
import { revealArea } from './reveal-area';
import { api } from './set-api';
import { lastOpenTarget } from './set-last-open-target';

function isEdgeGroup(group: DockGroup): boolean {
  return group.api.location.type === 'edge';
}

/**
 * Resolve where a generic open lands (see open-target doc above).
 * Reopens a collapsed edge area when it is the last active area;
 * a hidden one is left closed and main is targeted instead.
 */
export function openTargetGroup(): DockGroup | undefined {
  if (!api) return undefined;
  if (lastOpenTarget?.kind === 'edge') {
    const area = EDGE_AREAS[lastOpenTarget.area];
    const state = areaState(area);
    if (state === 'open') return areaGroup(area);
    if (state === 'collapsed') return revealArea(area);
    // Hidden: explicit close respected, fall through to main.
  } else if (lastOpenTarget?.kind === 'group') {
    const { groupId } = lastOpenTarget;
    const group = api.groups.find((entry) => entry.id === groupId);
    if (group && !isEdgeGroup(group)) return group;
    const area = group ? areaOfGroup(group) : null;
    if (group && area && areaState(area) === 'open') return group;
  }
  const active = api.activePanel;
  if (active) {
    const area = areaOfGroup(active.group);
    if (!area || areaState(area) === 'open') return active.group;
  }
  return (
    api.groups.find((group) => group.api.location.type === 'grid') ??
    api.groups.find((group) => !isEdgeGroup(group))
  );
}
