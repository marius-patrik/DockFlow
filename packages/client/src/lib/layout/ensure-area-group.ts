import type { SecondaryPanelLocation } from '@/store/app-store';
import { areaGroup } from './area-group';
import { clampEdgeSize } from './clamp-edge-size';
import type { DockGroup } from './core';
import { type EdgeArea, panelArea } from './edge-areas';
import { edgeMaxSize } from './edge-max-size';
import { edgeMinSize } from './edge-min-size';
import { groupPosition } from './group-position';
import { groupSize } from './group-size';
import { oppositeSide } from './opposite-side';
import { otherArea } from './other-area';
import { api } from './set-api';

/**
 * Create an area's edge group at `location`, or move the existing one
 * there (panels, active tab, size and open intent preserved). Header
 * stays on top at every location, like a normal tab bar, instead of
 * Dockview's edge-strip header (bottom/left/right). If the other area
 * occupies `location` it flips to the opposite side first (see the
 * conflict rule in the section header); `resolvingConflict` marks the
 * internal moves so they don't re-enter conflict resolution.
 */
export function ensureAreaGroup(
  area: EdgeArea,
  location: SecondaryPanelLocation,
  resolvingConflict = false,
): DockGroup | undefined {
  if (!api) return undefined;
  const existing = areaGroup(area);
  const existingPosition = existing ? groupPosition(existing) : null;
  if (existing && existingPosition === location) return existing;

  if (!resolvingConflict && (location === 'left' || location === 'right')) {
    const other = otherArea(area);
    const otherGroup = areaGroup(other);
    if (otherGroup && groupPosition(otherGroup) === location) {
      const flipped = oppositeSide(location);
      if (existing && existingPosition === flipped) {
        // Straight side-swap: the panel detours via bottom (the sidebar
        // cannot), freeing its side for the other area.
        ensureAreaGroup(panelArea, 'bottom', true);
        ensureAreaGroup(other, flipped, true);
        other.setStore({ location: flipped });
        other.persistLocation(flipped);
      } else {
        ensureAreaGroup(other, flipped, true);
        other.setStore({ location: flipped });
        other.persistLocation(flipped);
      }
    }
  }

  const size =
    existing && existingPosition
      ? groupSize(existing, existingPosition) || area.storeSize()
      : area.storeSize();
  const initialSize = size > edgeMinSize() ? clampEdgeSize(size) : area.defaultSize(location);

  area.moving = true;
  try {
    const groupApi = api.addEdgeGroup(location, {
      // Location-suffixed: during a move the old group (same base id)
      // still exists until its panels are transferred, and group ids
      // must be unique. Target suffix always differs from the source.
      id: existing ? `${area.groupId}-${location}` : area.groupId,
      initialSize,
      minimumSize: edgeMinSize(),
      ...(edgeMaxSize() > 0 ? { maximumSize: Math.max(edgeMinSize(), edgeMaxSize()) } : {}),
      autoHide: false,
    });
    groupApi.setHeaderPosition('top');
    const target = api.groups.find((group) => group.id === groupApi.id);
    if (existing && existingPosition && target) {
      const activeId = existing.activePanel?.id;
      for (const panel of [...existing.panels]) {
        panel.api.moveTo({ group: target, skipSetActive: true });
      }
      if (activeId) api.getPanel(activeId)?.api.setActive();
      api.removeEdgeGroup(existingPosition);
    }
    if (target) {
      api.setEdgeGroupVisible(location, area.wantedOpen);
      if (area.wantedOpen) target.api.expand();
      // Dockview's initialSize lands off by the collapsed-strip share
      // on right/bottom (a 280px left sidebar became 315px on the
      // right); setSize is exact, and for a hidden group it sets the
      // size it expands to.
      target.api.setSize(
        location === 'top' || location === 'bottom'
          ? { height: initialSize }
          : { width: initialSize },
      );
    }
    return target;
  } finally {
    area.moving = false;
  }
}
