import type { DockGroup } from './core';

/** Dockview position that lands a new tab inside `group` (empty
 * groups are referenced directly; there is no panel to anchor to). */
export function withinGroup(group: DockGroup) {
  const reference = group.activePanel ?? group.panels[0];
  return reference
    ? { referencePanel: reference, direction: 'within' as const }
    : { referenceGroup: group, direction: 'within' as const };
}
