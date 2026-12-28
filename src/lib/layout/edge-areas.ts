/**
 * Secondary edge areas (panel + sidebar tab area): area definitions, open-target resolution, dock-area state helpers. Split from layout.ts; public API re-exported there.
 */

import type { DockviewApi } from 'dockview-react';
import { clampEdgeAreaSize } from '@/lib/clamp-edge-area-size';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { loadLocalSettings, updateSettingsValues } from '@/lib/settings';
import { computedThemeVar } from '@/lib/theme';
import {
  type SecondaryPanelLocation,
  type SecondarySidebarSide,
  useAppStore,
} from '@/store/app-store';
import { api, applying, type DockGroup, type EdgeAreaId, lastOpenTarget } from './core';
import { isSecondaryAreaEnabled } from './edge-actions';
import { schedulePersist, syncStore } from './sync';

// --- secondary edge areas ----------------------------------------------------
// Two Dockview edge groups (built-in EdgeGroup module in dockview-core
// 8.11, not enterprise: AutoHide/AutoEdgeGroup are, and are not used):
// the secondary PANEL (bottom/right/left/top, `general.
// secondaryPanelLocation`) and the sidebar TAB AREA (left/right only;
// the one shell sidebar's content swapped for tabs, at the canonical
// `appearance.sidebarPosition`/`appearance.sidebarWidth` — legacy
// `general.secondarySidebarSide/Width` are fallbacks only, see
// docs/plans/one-shell-sidebar.md). Same Dockview instance as the
// main grid, so tab drag between
// either area and main (and between the two areas), the group header
// actions (+ / layout controls) and sash resizing are all native.
// Toggle-off is setEdgeGroupVisible(false): hidden, tabs retained.
// Group ids are fixed so a restored layout's edge groups are
// recognisable as ours.
//
// Dockview allows ONE edge group per position (addEdgeGroup throws on a
// duplicate), so the panel and the sidebar cannot both sit on the same
// side. Conflict rule: the area being opened/moved takes its configured
// side and the other area flips to the opposite side (tabs, size and
// open intent preserved; its store location + setting are updated so
// the UI tells the truth). A straight side-swap routes the panel
// through bottom temporarily, since the sidebar cannot go there.

export const SECONDARY_GROUP_ID = 'dockflow-secondary';
export const SECONDARY_SIDEBAR_GROUP_ID = 'dockflow-secondary-sidebar';
const SECONDARY_LOCATIONS: readonly SecondaryPanelLocation[] = ['bottom', 'right', 'left', 'top'];
const SECONDARY_DEFAULT_SIZE: Record<SecondaryPanelLocation, number> = {
  bottom: 240,
  top: 240,
  right: 320,
  left: 320,
};
const SECONDARY_SIDEBAR_DEFAULT_WIDTH = 280;
const EDGE_MIN_SIZE = 96;

/** Region geometry theme vars (§B), read live so profiles pin bounds
 * and defaults as data; constants above are the stock fallbacks. */
function edgeThemeSize(name: string, fallback: number, min: number, max: number): number {
  return typeof document === 'undefined'
    ? fallback
    : parseThemeVarNumber(computedThemeVar(name), fallback, min, max);
}
export function edgeMinSize(): number {
  return edgeThemeSize('--secondary-panel-min-size', EDGE_MIN_SIZE, 48, 400);
}
export function edgeMaxSize(): number {
  return edgeThemeSize('--secondary-panel-max-size', 0, 0, 1600);
}
export function clampEdgeSize(size: number): number {
  return clampEdgeAreaSize(size, edgeMinSize(), edgeMaxSize());
}

export interface EdgeArea {
  id: EdgeAreaId;
  groupId: string;
  /** User intent: open (visible + expanded), even when empty. Dockview
   * auto-collapses an emptied edge group to a strip; intent is what
   * re-expands it to the empty hint and what the blob persists. */
  wantedOpen: boolean;
  /** True while moving the edge group between locations (transient
   * states must not flip intent or persist half-moved layouts). */
  moving: boolean;
  /** Open state at the previous syncStore (forced-switch detection). */
  wasOpen: boolean;
  defaultSize: (location: SecondaryPanelLocation) => number;
  /** Configured location from settings (sidebar: its side). */
  settingLocation: () => SecondaryPanelLocation;
  storeLocation: () => SecondaryPanelLocation;
  storeOpen: () => boolean;
  storeEmpty: () => boolean;
  storeSize: () => number;
  setStore: (state: {
    open?: boolean;
    empty?: boolean;
    size?: number;
    location?: SecondaryPanelLocation;
  }) => void;
  /** Persist a flipped location after a side conflict (see header). */
  persistLocation: (location: SecondaryPanelLocation) => void;
}

/** Persist a flipped location after a side conflict. Merges into the
 * stored settings record, NOT updateSettingsValues' in-memory snapshot:
 * conflict resolution can run during initLayout, before applySettings
 * has loaded the user's values into that snapshot (it still holds
 * defaults), and merging into defaults would wipe their settings. */
function persistSetting(key: string, value: string) {
  updateSettingsValues({ ...loadLocalSettings().values, [key]: value });
}

export const panelArea: EdgeArea = {
  id: 'panel',
  groupId: SECONDARY_GROUP_ID,
  wantedOpen: false,
  moving: false,
  wasOpen: false,
  defaultSize: (location) =>
    clampEdgeSize(
      location === 'top' || location === 'bottom'
        ? edgeThemeSize(
            '--secondary-panel-default-height',
            SECONDARY_DEFAULT_SIZE[location],
            48,
            1200,
          )
        : edgeThemeSize(
            '--secondary-panel-default-width',
            SECONDARY_DEFAULT_SIZE[location],
            48,
            1600,
          ),
    ),
  settingLocation: () => {
    const value = loadLocalSettings().values['general.secondaryPanelLocation'];
    return isSecondaryLocation(value) ? value : 'bottom';
  },
  storeLocation: () => useAppStore.getState().secondaryLocation,
  storeOpen: () => useAppStore.getState().secondaryOpen,
  storeEmpty: () => useAppStore.getState().secondaryEmpty,
  storeSize: () => useAppStore.getState().secondarySize,
  setStore: (state) => useAppStore.getState().setSecondaryState(state),
  persistLocation: (location) => persistSetting('general.secondaryPanelLocation', location),
};

export const sidebarArea: EdgeArea = {
  id: 'sidebar',
  groupId: SECONDARY_SIDEBAR_GROUP_ID,
  wantedOpen: false,
  moving: false,
  wasOpen: false,
  defaultSize: () => {
    const values = loadLocalSettings().values;
    const width = values['appearance.sidebarWidth'] ?? values['general.secondarySidebarWidth'];
    return clampEdgeSize(
      typeof width === 'number' && width >= edgeMinSize()
        ? width
        : edgeThemeSize(
            '--secondary-sidebar-default-width',
            SECONDARY_SIDEBAR_DEFAULT_WIDTH,
            48,
            1600,
          ),
    );
  },
  settingLocation: () => {
    const values = loadLocalSettings().values;
    const side = values['appearance.sidebarPosition'] ?? values['general.secondarySidebarSide'];
    return side === 'right' ? 'right' : 'left';
  },
  storeLocation: () => useAppStore.getState().secondarySidebarSide,
  storeOpen: () => useAppStore.getState().secondarySidebarOpen,
  storeEmpty: () => useAppStore.getState().secondarySidebarEmpty,
  storeSize: () => useAppStore.getState().secondarySidebarSize,
  setStore: (state) =>
    useAppStore.getState().setSecondarySidebarState({
      ...(state.open !== undefined ? { open: state.open } : {}),
      ...(state.empty !== undefined ? { empty: state.empty } : {}),
      ...(state.size !== undefined ? { size: state.size } : {}),
      ...(state.location === 'left' || state.location === 'right' ? { side: state.location } : {}),
    }),
  persistLocation: (location) => {
    if (location === 'left' || location === 'right') {
      persistSetting('appearance.sidebarPosition', location);
    }
  },
};

const EDGE_AREAS: Record<EdgeAreaId, EdgeArea> = { panel: panelArea, sidebar: sidebarArea };

export const otherArea = (area: EdgeArea): EdgeArea =>
  area.id === 'panel' ? sidebarArea : panelArea;
export const oppositeSide = (side: 'left' | 'right'): 'left' | 'right' =>
  side === 'left' ? 'right' : 'left';

/**
 * Open-target behaviour for generic opens (sidebar pinned list, palette,
 * menus, keybindings, sidebar file tree — everything that calls
 * openPanel/openFileInEditor/openDocumentFile without naming a group):
 *
 * - A panel that already exists is revealed where it lives, never moved.
 *   If it lives in a collapsed/hidden edge area, that area reopens
 *   (visible + expanded) around it.
 * - A new panel opens in the LAST ACTIVE AREA: the group of the most
 *   recently active panel, tracked in syncStore. Collapsing/hiding an
 *   edge area makes Dockview hand active status to a main panel; that
 *   forced switch does NOT overwrite the last active area, so the edge
 *   area stays the target until the user genuinely activates a panel
 *   elsewhere.
 * - If that last active area is an edge area and it is merely
 *   COLLAPSED (strip still visible), opening reopens it (expand) and
 *   the tab lands there. If it is HIDDEN (explicitly toggled off),
 *   the close is respected: the tab opens in the main area instead,
 *   and main becomes the last active area. No silent misrouting either
 *   way — the destination is always one of those documented cases.
 * - With no last active area (fresh workspace, group since removed),
 *   the active panel's group wins, then the first main-grid group,
 *   then Dockview's default placement.
 */

export function isSecondaryLocation(value: unknown): value is SecondaryPanelLocation {
  return SECONDARY_LOCATIONS.includes(value as SecondaryPanelLocation);
}

export function isSecondarySidebarSide(value: unknown): value is SecondarySidebarSide {
  return value === 'left' || value === 'right';
}

function isSidebarGroupId(id: string): boolean {
  return id.startsWith(SECONDARY_SIDEBAR_GROUP_ID);
}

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

export function areaOfGroup(group: DockGroup): EdgeArea | null {
  if (group.api.location.type !== 'edge') return null;
  return isSidebarGroupId(group.id) ? sidebarArea : panelArea;
}

export function groupPosition(group: DockGroup): SecondaryPanelLocation | null {
  const location = group.api.location;
  return location.type === 'edge' ? location.position : null;
}

export function groupSize(group: DockGroup, position: SecondaryPanelLocation): number {
  const box = group.api.boundingBox;
  if (!box) return 0;
  return position === 'bottom' || position === 'top' ? box.height : box.width;
}

function isEdgeGroup(group: DockGroup): boolean {
  return group.api.location.type === 'edge';
}

/** Edge area state: 'open' (visible+expanded), 'collapsed' (strip
 * visible), 'hidden' (toggled off / no group). See open-target doc. */
export function areaState(area: EdgeArea): 'open' | 'collapsed' | 'hidden' {
  if (!api) return 'hidden';
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (!group || !position || !api.isEdgeGroupVisible(position)) return 'hidden';
  return group.api.isCollapsed() ? 'collapsed' : 'open';
}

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

/** Reveal an existing panel where it lives, reopening its edge area
 * around it if needed (never moves the panel to another area). */
export function revealPanel(panel: NonNullable<ReturnType<DockviewApi['getPanel']>>) {
  const area = areaOfGroup(panel.group);
  if (area && areaState(area) !== 'open') revealArea(area);
  panel.api.setActive();
}

/** Mirror an edge area's state into the store (toggle icon/aria, empty
 * hint). Returns whether the area is open (visible + expanded). */
export function syncAreaStore(area: EdgeArea): boolean {
  if (!api) return false;
  const group = areaGroup(area);
  if (!group) {
    // Closed via the group's own close control (or never created):
    // intent is off, unless we are mid-move/load where absence is
    // transient.
    if (!area.moving && !applying) area.wantedOpen = false;
    if (area.storeOpen() || !area.storeEmpty()) {
      area.setStore({ open: false, empty: true });
    }
    return false;
  }
  const position = groupPosition(group);
  const open = position ? api.isEdgeGroupVisible(position) && !group.api.isCollapsed() : false;
  const size = position ? groupSize(group, position) : 0;
  const next = {
    open,
    empty: group.panels.length === 0,
    ...(position ? { location: position } : {}),
    // Keep the last expanded size while hidden/collapsed (slot is 0/strip).
    ...(open && size > 0 ? { size } : {}),
  };
  if (
    next.open !== area.storeOpen() ||
    next.empty !== area.storeEmpty() ||
    (next.location && next.location !== area.storeLocation()) ||
    (next.size !== undefined && Math.abs(next.size - area.storeSize()) > 1)
  ) {
    area.setStore(next);
  }
  // Emptied while open (last tab closed/dragged away): Dockview
  // auto-collapsed it; re-expand to the empty hint instead of a strip.
  if (area.wantedOpen && group.panels.length === 0 && group.api.isCollapsed()) {
    queueMicrotask(() => {
      const current = areaGroup(area);
      const pos = current ? groupPosition(current) : null;
      if (!api || !current || !pos || !area.wantedOpen) return;
      api.setEdgeGroupVisible(pos, true);
      current.api.expand();
      syncStore();
      schedulePersist();
    });
  }
  return open;
}
