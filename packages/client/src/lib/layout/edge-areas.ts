/**
 * Secondary edge areas (panel + sidebar tab area): area definitions, open-target resolution, dock-area state helpers. Split from layout.ts; public API re-exported there.
 */

import { loadLocalSettings, updateSettingsValues } from '@/lib/settings';
import { type SecondaryPanelLocation, useAppStore } from '@/store/app-store';
import { clampEdgeSize } from './clamp-edge-size';
import type { EdgeAreaId } from './core';
import { edgeThemeSize } from './edge-areas-edge-theme-size';
import { edgeMinSize } from './edge-min-size';
import { isSecondaryLocation } from './is-secondary-location';
// --- secondary edge areas ----------------------------------------------------
// Two Dockview edge groups (built-in EdgeGroup module in dockview-core
// 8.11, not enterprise: AutoHide/AutoEdgeGroup are, and are not used):
// the secondary PANEL (bottom/right/left/top, `general.
// secondaryPanelLocation`) and the sidebar TAB AREA (left/right only,
// independent of the primary shell sidebar: its own
// `general.secondarySidebarSide/Width`, so primary-right +
// secondary-left shows both at once — see
// .agents/requirements/one-shell-sidebar.md). Same Dockview instance as the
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

export const SECONDARY_LOCATIONS: readonly SecondaryPanelLocation[] = [
  'bottom',
  'right',
  'left',
  'top',
];

const SECONDARY_DEFAULT_SIZE: Record<SecondaryPanelLocation, number> = {
  bottom: 240,
  top: 240,
  right: 320,
  left: 320,
};

const SECONDARY_SIDEBAR_DEFAULT_WIDTH = 280;

export const EDGE_MIN_SIZE = 96;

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
    const width = values['general.secondarySidebarWidth'];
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
    return values['general.secondarySidebarSide'] === 'right' ? 'right' : 'left';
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
      persistSetting('general.secondarySidebarSide', location);
    }
  },
};

export const EDGE_AREAS: Record<EdgeAreaId, EdgeArea> = { panel: panelArea, sidebar: sidebarArea };
