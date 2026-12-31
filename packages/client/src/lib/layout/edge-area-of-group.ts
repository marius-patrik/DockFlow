import { areaOfGroup } from './area-of-group';
import type { EdgeAreaId } from './core';
import { api } from './set-api';

/** Which edge area a group belongs to (null = main grid / floating).
 * GroupHeaderActions uses it to label/route the tab-bar X. */
export function edgeAreaOfGroup(group: { id: string }): EdgeAreaId | null {
  const found = api?.groups.find((entry) => entry.id === group.id);
  return found ? (areaOfGroup(found)?.id ?? null) : null;
}
