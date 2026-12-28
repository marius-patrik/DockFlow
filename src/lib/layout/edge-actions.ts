/**
 * Edge-area actions: enable/zen handling, create/move/toggle/close an edge group, open panels into an area. Split from layout.ts.
 */

import type { PanelId } from '@/lib/layout/panel-registry';
import { loadLocalSettings } from '@/lib/settings';
import {
  type SecondaryPanelLocation,
  type SecondarySidebarSide,
  useAppStore,
} from '@/store/app-store';
import { api, type DockGroup, type EdgeAreaId } from './core';
import {
  areaGroup,
  areaOfGroup,
  areaState,
  clampEdgeSize,
  type EdgeArea,
  edgeMaxSize,
  edgeMinSize,
  groupPosition,
  groupSize,
  oppositeSide,
  otherArea,
  panelArea,
  sidebarArea,
} from './edge-areas';
import { openPanel, openPanelInGroup } from './panels';
import { saveLayout, syncStore } from './sync';

/**
 * General customisation: an edge area can be disabled completely
 * (general.secondaryPanelEnabled / general.secondarySidebarEnabled,
 * default on; profiles may set them, e.g. macOS). Disabled areas never
 * open — toggle, keybinding, palette, menus and open-in-area all land
 * here — and an already-open area hides.
 */
export function isSecondaryAreaEnabled(areaId: EdgeAreaId): boolean {
  const key =
    areaId === 'panel' ? 'general.secondaryPanelEnabled' : 'general.secondarySidebarEnabled';
  return loadLocalSettings().values[key] !== false;
}

/** Hide a disabled area if it is open (setting/profile just turned off). */
export function applySecondaryEnabledSettings() {
  if (!api) return;
  for (const area of [panelArea, sidebarArea]) {
    if (isSecondaryAreaEnabled(area.id)) continue;
    area.wantedOpen = false;
    const group = areaGroup(area);
    const position = group ? groupPosition(group) : null;
    if (group && position && api.isEdgeGroupVisible(position)) {
      if (group.api.isMaximized()) group.api.exitMaximized();
      api.setEdgeGroupVisible(position, false);
    }
  }
  syncStore();
  saveLayout();
}
let zenAreaSnapshot: Record<EdgeAreaId, boolean> | null = null;

/**
 * Zen mode hides both edge areas and restores their previous open
 * intent on exit (general shell behaviour, every profile). Tabs are
 * retained; only visibility changes, like toggling each area off/on.
 */
export function applyZenModeAreas(zen: boolean) {
  if (!api) return;
  if (zen) {
    zenAreaSnapshot = { panel: panelArea.wantedOpen, sidebar: sidebarArea.wantedOpen };
    for (const area of [panelArea, sidebarArea]) {
      area.wantedOpen = false;
      const group = areaGroup(area);
      const position = group ? groupPosition(group) : null;
      if (group && position && api.isEdgeGroupVisible(position)) {
        if (group.api.isMaximized()) group.api.exitMaximized();
        api.setEdgeGroupVisible(position, false);
      }
    }
  } else if (zenAreaSnapshot) {
    for (const area of [panelArea, sidebarArea]) {
      if (!zenAreaSnapshot[area.id] || !isSecondaryAreaEnabled(area.id)) continue;
      area.wantedOpen = true;
      const group = ensureAreaGroup(area, area.storeLocation());
      if (group) {
        api.setEdgeGroupVisible(area.storeLocation(), true);
        group.api.expand();
      }
    }
    zenAreaSnapshot = null;
  }
  syncStore();
  saveLayout();
}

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

/** Toggle an edge area at its configured location. */
function toggleArea(area: EdgeArea) {
  if (!api) return;
  if (!isSecondaryAreaEnabled(area.id)) {
    applySecondaryEnabledSettings();
    return;
  }
  const location = area.storeLocation();
  const group = ensureAreaGroup(area, location);
  if (!group) return;
  const open = api.isEdgeGroupVisible(location) && !group.api.isCollapsed();
  area.wantedOpen = !open;
  if (open) {
    if (group.api.isMaximized()) group.api.exitMaximized();
    api.setEdgeGroupVisible(location, false);
  } else {
    api.setEdgeGroupVisible(location, true);
    group.api.expand();
    // Focus its tab like VS Code's panel toggle; empty stays unfocused.
    const panel = group.activePanel ?? group.panels[0];
    panel?.api.setActive();
  }
  syncStore();
  saveLayout();
}

export function toggleSecondaryPanel() {
  toggleArea(panelArea);
}

export function toggleSecondarySidebar() {
  toggleArea(sidebarArea);
}

/**
 * Show/hide the secondary sidebar to a target state
 * (workbench.secondarySideBarDefaultVisibility). No-op when already
 * there; respects the enabled setting via toggleArea.
 */
export function setSecondarySidebarVisible(visible: boolean) {
  if (useAppStore.getState().secondarySidebarOpen === visible) return;
  toggleArea(sidebarArea);
}

/**
 * Close an edge area for good (its tab-bar X): every tab in it is
 * closed and the edge group collapses + hides, persisted as closed.
 * Dockview's group api.close() cannot do this — removeGroup early-
 * returns for edge groups, so the X was a no-op there. Intent is
 * cleared BEFORE closing panels, otherwise syncAreaStore would
 * re-expand the emptied group to its empty hint. Reopening (toggle /
 * openPanelIn*) reveals the same group, empty, at its last size; the
 * location/size meta in the blob is untouched.
 */
function closeArea(area: EdgeArea) {
  if (!api) return;
  area.wantedOpen = false;
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (group && position) {
    if (group.api.isMaximized()) group.api.exitMaximized();
    for (const panel of [...group.panels]) panel.api.close();
    // Re-resolve: closing the last tab auto-collapses the group, and
    // the group object may have been re-registered during the closes.
    const current = areaGroup(area);
    const currentPosition = current ? groupPosition(current) : null;
    if (current && currentPosition) {
      current.api.collapse();
      api.setEdgeGroupVisible(currentPosition, false);
    }
  }
  syncStore();
  saveLayout();
}

export function closeSecondaryPanel() {
  closeArea(panelArea);
}

export function closeSecondarySidebar() {
  closeArea(sidebarArea);
}

/** Which edge area a group belongs to (null = main grid / floating).
 * GroupHeaderActions uses it to label/route the tab-bar X. */
export function edgeAreaOfGroup(group: { id: string }): EdgeAreaId | null {
  const found = api?.groups.find((entry) => entry.id === group.id);
  return found ? (areaOfGroup(found)?.id ?? null) : null;
}

/** Apply a new configured location live (setting change). Only moves
 * an existing group; a never-opened area is created at the new
 * location on first toggle (no empty group materialises). */
function setAreaLocation(area: EdgeArea, location: SecondaryPanelLocation) {
  if (area.storeLocation() === location && areaGroup(area)) return;
  area.setStore({ location });
  if (!api) return;
  if (areaGroup(area)) ensureAreaGroup(area, location);
  syncStore();
  saveLayout();
}

export function setSecondaryPanelLocation(location: SecondaryPanelLocation) {
  setAreaLocation(panelArea, location);
}

export function setSecondarySidebarSide(side: SecondarySidebarSide) {
  setAreaLocation(sidebarArea, side);
}

/** Apply the canonical sidebar width live to the tab area (setting change):
 * resizes the group when it exists and is open; otherwise the width
 * is the initial size on first open (see sidebarArea.defaultSize). */
export function setSecondarySidebarWidth(width: number) {
  if (!api || !Number.isFinite(width)) return;
  const group = areaGroup(sidebarArea);
  if (!group || areaState(sidebarArea) !== 'open') return;
  group.api.setSize({ width: clampEdgeSize(width) });
  syncStore();
  saveLayout();
}

/** Open (or move) a panel as a tab in an edge area, showing it. */
function openPanelInArea(area: EdgeArea, id: PanelId) {
  if (!api) return;
  if (!isSecondaryAreaEnabled(area.id)) {
    openPanel(id);
    return;
  }
  const location = area.storeLocation();
  area.wantedOpen = true;
  const group = ensureAreaGroup(area, location);
  if (!group) return;
  api.setEdgeGroupVisible(location, true);
  group.api.expand();
  openPanelInGroup(id, group);
  syncStore();
  saveLayout();
}

export function openPanelInSecondary(id: PanelId) {
  openPanelInArea(panelArea, id);
}

export function openPanelInSecondarySidebar(id: PanelId) {
  openPanelInArea(sidebarArea, id);
}
