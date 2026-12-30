import { areaGroup } from './area-group';
import type { EdgeArea } from './edge-areas';
import { ensureAreaGroup } from './ensure-area-group';
import { groupPosition } from './group-position';
import { api } from './set-api';

/**
 * Reconcile an edge area after a layout load: the location setting
 * wins over wherever the blob's edge group was saved (move tabs there),
 * open intent comes from blob meta (old blobs: derived from the restored
 * edge group's visibility), and an open-but-empty area expands to its
 * hint instead of Dockview's collapsed strip.
 */
export function reconcileArea(area: EdgeArea, meta: { open: boolean; size?: number } | undefined) {
  if (!api) return;
  const location = area.settingLocation();
  area.setStore({
    location,
    ...(typeof meta?.size === 'number' && meta.size > 0 ? { size: meta.size } : {}),
  });
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  const derivedOpen = Boolean(
    group && position && api.isEdgeGroupVisible(position) && !group.api.isCollapsed(),
  );
  area.wantedOpen = meta ? meta.open === true : derivedOpen;
  if (!group && !area.wantedOpen) return;
  const ensured = ensureAreaGroup(area, location);
  if (!ensured) return;
  ensured.api.setHeaderPosition('top');
  api.setEdgeGroupVisible(location, area.wantedOpen);
  if (area.wantedOpen) ensured.api.expand();
}
