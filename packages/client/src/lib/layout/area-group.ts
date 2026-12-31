import type { DockGroup } from './core';
import { type EdgeArea, SECONDARY_GROUP_ID } from './edge-areas';
import { isSidebarGroupId } from './edge-areas-is-sidebar-group-id';
import { api } from './set-api';

export function areaGroup(area: EdgeArea): DockGroup | undefined {
  // Ours by id prefix (location-suffixed after a move, see
  // ensureAreaGroup). The panel additionally adopts any unrecognised
  // edge group (e.g. restored under another id — legacy layouts only
  // ever had the panel); the sidebar is recognised by id only, so the
  // two can never claim the same group.
  const byId = api?.groups.find((group) =>
    area.id === 'sidebar'
      ? isSidebarGroupId(group.id)
      : group.id.startsWith(SECONDARY_GROUP_ID) && !isSidebarGroupId(group.id),
  );
  if (byId || area.id === 'sidebar') return byId;
  return api?.groups.find(
    (group) => group.api.location.type === 'edge' && !isSidebarGroupId(group.id),
  );
}
