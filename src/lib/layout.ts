import type { DockviewApi, DockviewReadyEvent, SerializedDockview } from 'dockview-react';
import { useSyncExternalStore } from 'react';
import { clampEdgeAreaSize } from '@/lib/clamp-edge-area-size';
import {
  DOCUMENT_FILE_COMPONENT,
  documentPanelId,
  documentPathFromPanelId,
  LEGACY_PDF_FILE_COMPONENT,
} from '@/lib/document';
import {
  distributePanels,
  type EditorGroupLayoutId,
  editorGroupLayoutPreset,
} from '@/lib/editor-group-layout';
import {
  BROWSER_PAGE_COMPONENT,
  BROWSER_PAGE_PREFIX,
  EDITOR_FILE_COMPONENT,
  EDITOR_FILE_TAB,
  editorPanelId,
  PANEL_IDS,
  type PanelId,
  panelTitle,
  pathFromPanelId,
  SEARCH_EDITOR_COMPONENT,
  SEARCH_EDITOR_PREFIX,
} from '@/lib/layout/panel-registry';
import { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
import { resolveMotionPreference } from '@/lib/motion-preference/resolve-motion-preference';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import {
  closableTabIds,
  popClosedFile,
  pushClosedFile,
  savedClosableTabIds,
} from '@/lib/pinned-tabs';
import { decidePreviewOpen, keepPreviewOpen } from '@/lib/preview-tabs';
import { DOCUMENT_APP_MODE_KEY } from '@/lib/resolve-document-app-mode';
import {
  getSettingsValues,
  loadLocalSettings,
  subscribeSettings,
  updateSettingsValues,
} from '@/lib/settings';
import { computedThemeVar } from '@/lib/theme';
import { computeTilingRects, tilingSplitTree } from '@/lib/window-manager/compute-tiling-rects';
import {
  duplicateWorkspaceSlot,
  floatingGridRects,
  showDesktopPlan,
  stickyPanelsToCarry,
  toggleStickyPanel,
} from '@/lib/window-manager/desktop-ops';
import { directionalNeighbor } from '@/lib/window-manager/directional-neighbor';
import { cascadeRects, centreRect, cycleIndex } from '@/lib/window-manager/floating-arrange';
import {
  moveWindowRect,
  resizeWindowRect,
  windowIndexAtPoint,
} from '@/lib/window-manager/resize-window-rect';
import {
  removeFromScratchpad,
  scratchpadRect,
  scratchpadTogglePlan,
  sendToScratchpad,
  setScratchpadShown,
} from '@/lib/window-manager/scratchpad';
import { clampWindowRect, snapRect } from '@/lib/window-manager/snap-rect';
import { tilingLayoutToApply } from '@/lib/window-manager/tiling-setting';
import {
  matchWindowRule,
  moveWindowRule,
  replaceWindowRule,
  upsertWindowRule,
  type WindowRule,
} from '@/lib/window-manager/window-rules';
import {
  type Direction,
  type SnapZone,
  TILING_LAYOUTS,
  type TilingLayoutId,
  type WindowMode,
  type WindowRect,
} from '@/lib/window-manager/window-types';
import {
  defaultWindowsMeta,
  nextWorkspace,
  parseWindowsMeta,
  type WindowsMeta,
} from '@/lib/window-manager/workspace-model';
import {
  adjacentWorkspaceId,
  canDeleteWorkspace,
  moveWorkspaceSlot,
  renameWorkspaceSlot,
} from '@/lib/window-manager/workspace-ops';
import { animateWindowMinimize } from '@/lib/window-minimize/animate-window-minimize';
import { resolveWindowMinimizeEffect } from '@/lib/window-minimize/resolve-window-minimize-effect';
import { normalizeSearchEditorSpec } from '@/lib/workspace-search/normalize-search-editor-spec';
import type { SearchEditorSpec } from '@/lib/workspace-search/search-editor-spec';
import { searchEditorTitle } from '@/lib/workspace-search/search-editor-title';
import {
  type LayoutBlob,
  registerEditorOpener,
  type SecondaryPanelLocation,
  type SecondarySidebarSide,
  useAppStore,
} from '@/store/app-store';

export * from '@/lib/layout/panel-registry';
export type { WindowRule } from '@/lib/window-manager/window-rules';
export type {
  Direction,
  SnapZone,
  TilingLayoutId,
  WindowMode,
  WindowRect,
} from '@/lib/window-manager/window-types';
export { TILING_LAYOUTS } from '@/lib/window-manager/window-types';
export type { SecondaryPanelLocation, SecondarySidebarSide };
export { windowIndexAtPoint };

const globalSlot = globalThis as { __dockflowApi?: DockviewApi | null };
let api: DockviewApi | null = globalSlot.__dockflowApi ?? null;
if (api) {
  // Module was hot-reloaded while Dockview stayed mounted: re-register the
  // editor opener (store module may have reloaded too) so openFile works.
  registerEditorOpener((path, options) => openFileInEditor(path, options));
}
let disposables: Array<{ dispose: () => void }> = [];
let persistTimer: ReturnType<typeof setTimeout> | null = null;
/** Set by the app shell: pushes the layout blob to the account (Postgres). */
let syncHandler: ((blob: LayoutBlob) => void) | null = null;
/** True while applying a layout programmatically, to avoid save loops. */
let applying = false;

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
function edgeMinSize(): number {
  return edgeThemeSize('--secondary-panel-min-size', EDGE_MIN_SIZE, 48, 400);
}
function edgeMaxSize(): number {
  return edgeThemeSize('--secondary-panel-max-size', 0, 0, 1600);
}
function clampEdgeSize(size: number): number {
  return clampEdgeAreaSize(size, edgeMinSize(), edgeMaxSize());
}

export type EdgeAreaId = 'panel' | 'sidebar';

interface EdgeArea {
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

const panelArea: EdgeArea = {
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

const sidebarArea: EdgeArea = {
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

const otherArea = (area: EdgeArea): EdgeArea => (area.id === 'panel' ? sidebarArea : panelArea);
const oppositeSide = (side: 'left' | 'right'): 'left' | 'right' =>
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
type OpenTarget = { kind: 'edge'; area: EdgeAreaId } | { kind: 'group'; groupId: string };
let lastOpenTarget: OpenTarget | null = null;
/** True for the remainder of the task in which an edge area closed:
 * Dockview's forced active-panel switch (layout + active events, in
 * either order) must not be recorded as a genuine area change. A real
 * user activation arrives in a later task, after the microtask reset. */
let suppressTargetRecord = false;

export function isSecondaryLocation(value: unknown): value is SecondaryPanelLocation {
  return SECONDARY_LOCATIONS.includes(value as SecondaryPanelLocation);
}

export function isSecondarySidebarSide(value: unknown): value is SecondarySidebarSide {
  return value === 'left' || value === 'right';
}

type DockGroup = DockviewApi['groups'][number];

function isSidebarGroupId(id: string): boolean {
  return id.startsWith(SECONDARY_SIDEBAR_GROUP_ID);
}

function areaGroup(area: EdgeArea): DockGroup | undefined {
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

function areaOfGroup(group: DockGroup): EdgeArea | null {
  if (group.api.location.type !== 'edge') return null;
  return isSidebarGroupId(group.id) ? sidebarArea : panelArea;
}

function groupPosition(group: DockGroup): SecondaryPanelLocation | null {
  const location = group.api.location;
  return location.type === 'edge' ? location.position : null;
}

function groupSize(group: DockGroup, position: SecondaryPanelLocation): number {
  const box = group.api.boundingBox;
  if (!box) return 0;
  return position === 'bottom' || position === 'top' ? box.height : box.width;
}

function isEdgeGroup(group: DockGroup): boolean {
  return group.api.location.type === 'edge';
}

/** Edge area state: 'open' (visible+expanded), 'collapsed' (strip
 * visible), 'hidden' (toggled off / no group). See open-target doc. */
function areaState(area: EdgeArea): 'open' | 'collapsed' | 'hidden' {
  if (!api) return 'hidden';
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (!group || !position || !api.isEdgeGroupVisible(position)) return 'hidden';
  return group.api.isCollapsed() ? 'collapsed' : 'open';
}

/** Show an edge area (visible + expanded) and record intent. */
function revealArea(area: EdgeArea): DockGroup | undefined {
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
function openTargetGroup(): DockGroup | undefined {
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
function revealPanel(panel: NonNullable<ReturnType<DockviewApi['getPanel']>>) {
  const area = areaOfGroup(panel.group);
  if (area && areaState(area) !== 'open') revealArea(area);
  panel.api.setActive();
}

/** Mirror an edge area's state into the store (toggle icon/aria, empty
 * hint). Returns whether the area is open (visible + expanded). */
function syncAreaStore(area: EdgeArea): boolean {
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

/**
 * Main-area emptiness + edge slot geometry, mirrored for the shell
 * overlays (App.tsx) via useSyncExternalStore. This cannot ride on the
 * Zustand store's panelIds: that list is every panel (sidebar indicators
 * need it), so "tabs only in an edge area" looked like a non-empty main
 * area and the empty-workspace hint vanished. mainEmpty therefore keys
 * on grid-location panels only (edge/floating panels don't count).
 * The slot sizes are each edge group's visible slot size along its
 * axis — expanded size, collapsed-strip size, or 0 when hidden — so
 * the hint card can be inset to the exact main slot in every state.
 */
export interface DockAreaState {
  mainEmpty: boolean;
  /** Either edge area maximised (empty-workspace hint must yield). */
  secondaryMaximized: boolean;
  secondarySlotSize: number;
  secondarySidebarSlotSize: number;
}

let dockAreaState: DockAreaState = {
  mainEmpty: true,
  secondaryMaximized: false,
  secondarySlotSize: 0,
  secondarySidebarSlotSize: 0,
};
const dockAreaListeners = new Set<() => void>();

function subscribeDockAreaState(listener: () => void): () => void {
  dockAreaListeners.add(listener);
  return () => {
    dockAreaListeners.delete(listener);
  };
}

function getDockAreaState(): DockAreaState {
  return dockAreaState;
}

export function useDockAreaState(): DockAreaState {
  return useSyncExternalStore(subscribeDockAreaState, getDockAreaState, getDockAreaState);
}

function areaSlotSize(area: EdgeArea): number {
  if (!api) return 0;
  const group = areaGroup(area);
  const position = group ? groupPosition(group) : null;
  if (!group || !position || !api.isEdgeGroupVisible(position)) return 0;
  return Math.round(groupSize(group, position));
}

function syncDockAreaState() {
  if (!api) return;
  const next: DockAreaState = {
    mainEmpty: !api.panels.some((panel) => panel.group.api.location.type === 'grid'),
    secondaryMaximized: Boolean(
      areaGroup(panelArea)?.api.isMaximized() || areaGroup(sidebarArea)?.api.isMaximized(),
    ),
    secondarySlotSize: areaSlotSize(panelArea),
    secondarySidebarSlotSize: areaSlotSize(sidebarArea),
  };
  if (
    next.mainEmpty !== dockAreaState.mainEmpty ||
    next.secondaryMaximized !== dockAreaState.secondaryMaximized ||
    next.secondarySlotSize !== dockAreaState.secondarySlotSize ||
    next.secondarySidebarSlotSize !== dockAreaState.secondarySidebarSlotSize
  ) {
    dockAreaState = next;
    for (const listener of dockAreaListeners) listener();
  }
}

export function setLayoutSyncHandler(handler: ((blob: LayoutBlob) => void) | null) {
  syncHandler = handler;
}

export function getDockviewApi(): DockviewApi | null {
  return api;
}

/** Re-assert wiring after HMR module reloads (api/opener may have reset). */
export function ensureLayoutWiring() {
  if (!api && globalSlot.__dockflowApi) api = globalSlot.__dockflowApi;
  if (api) {
    registerEditorOpener((path, options) => openFileInEditor(path, options));
    syncStore();
  }
}

let ensuringMainGroup = false;

/**
 * The main tab bar never disappears: an empty main area keeps a real
 * (empty) grid group, so its header (+ / layout controls) is always on
 * screen, exactly like an emptied edge area keeps its group. Dockview
 * removes a grid group when its last tab closes / drags away / floats,
 * and a fresh/cleared layout has none — recreate it on every sync.
 * The empty group is also the generic open target, so the next panel
 * lands in it. Serialisation prunes the empty leaf on load
 * (pruneSerializedLayout) and this recreates it, so blobs are unchanged.
 */
function ensureMainGroup() {
  if (!api || ensuringMainGroup) return;
  if (api.groups.some((group) => group.api.location.type === 'grid')) return;
  ensuringMainGroup = true;
  try {
    api.addGroup();
  } catch {
    // Mid-teardown (HMR / unmount): next sync recreates it.
  } finally {
    ensuringMainGroup = false;
  }
}

const PINNED_PANEL_IDS_KEY = 'dockflow:pinnedPanelIds';
let pinnedPanelIdSet: Set<string> | null = null;
function loadPinnedPanelIds(): Set<string> {
  if (pinnedPanelIdSet) return pinnedPanelIdSet;
  try {
    const raw = localStorage.getItem(PINNED_PANEL_IDS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    pinnedPanelIdSet = new Set(
      Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [],
    );
  } catch {
    pinnedPanelIdSet = new Set();
  }
  return pinnedPanelIdSet;
}
function savePinnedPanelIds() {
  try {
    localStorage.setItem(PINNED_PANEL_IDS_KEY, JSON.stringify([...loadPinnedPanelIds()]));
  } catch {}
}

function syncStore() {
  if (!api) return;
  ensureMainGroup();
  const store = useAppStore.getState();
  const panelOpen = syncAreaStore(panelArea);
  const sidebarOpen = syncAreaStore(sidebarArea);
  syncDockAreaState();
  // Last-active-area tracking (see open-target doc): record the active
  // panel's area, except on the sync where an edge area just closed —
  // Dockview forcibly activates a main panel then, and that switch must
  // not steal the target. A later genuine activation elsewhere (area
  // already closed) records normally.
  const justClosed = (panelArea.wasOpen && !panelOpen) || (sidebarArea.wasOpen && !sidebarOpen);
  if (justClosed && !suppressTargetRecord) {
    suppressTargetRecord = true;
    queueMicrotask(() => {
      suppressTargetRecord = false;
    });
  }
  panelArea.wasOpen = panelOpen;
  sidebarArea.wasOpen = sidebarOpen;
  const activePanel = api.activePanel;
  if (activePanel && !suppressTargetRecord) {
    const area = areaOfGroup(activePanel.group);
    if (area) {
      if (area.id === 'panel' ? panelOpen : sidebarOpen) {
        lastOpenTarget = { kind: 'edge', area: area.id };
      }
    } else {
      lastOpenTarget = { kind: 'group', groupId: activePanel.group.id };
    }
  }
  const panelIds = api.panels.map((panel) => panel.id);
  if (panelIds.join('\n') !== store.panelIds.join('\n')) store.setPanelIds(panelIds);
  const pinnedSet = loadPinnedPanelIds();
  const pinnedPanelIds = api.panels
    .filter((panel) => pinnedSet.has(panel.id))
    .map((panel) => panel.id);
  if (pinnedPanelIds.join('\n') !== store.pinnedPanelIds.join('\n')) {
    store.setPinnedPanelIds(pinnedPanelIds);
  }
  const activePanelId = api.activePanel?.id ?? null;
  if (activePanelId !== store.activePanelId) store.setActivePanelId(activePanelId);
  const openFiles = panelIds
    .map((id) => pathFromPanelId(id))
    .filter((path): path is string => path !== null);
  if (openFiles.join('\n') !== store.openFiles.join('\n')) store.setOpenFiles(openFiles);
  const activeFile = pathFromPanelId(activePanelId);
  if (activeFile && activeFile !== store.selectedFile) store.setSelectedFile(activeFile);
}

function currentBlob(): LayoutBlob | null {
  if (!api) return null;
  const store = useAppStore.getState();
  return {
    version: 1,
    layout: api.toJSON(),
    floatingCoords: 'viewport',
    windows: windowsMeta,
    secondary: {
      open: panelArea.wantedOpen,
      location: store.secondaryLocation,
      ...(store.secondarySize > 0 ? { size: Math.round(store.secondarySize) } : {}),
    },
    secondarySidebar: {
      open: sidebarArea.wantedOpen,
      side: store.secondarySidebarSide,
      ...(store.secondarySidebarSize > 0 ? { size: Math.round(store.secondarySidebarSize) } : {}),
    },
  };
}

export type TabBarPosition = 'top' | 'bottom' | 'left' | 'right';

/** Move every grid group's tab bar to one edge (appearance.tabBarPosition;
 *  edge groups keep their own header). */
export function applyTabBarPosition(position: TabBarPosition) {
  if (!api) return;
  for (const group of api.groups) {
    if (group.api.location.type !== 'grid') continue;
    group.api.setHeaderPosition(position);
  }
}

/** Persist to localStorage (via the Zustand store) and sync to the account. */
export function saveLayout() {
  const blob = currentBlob();
  if (!blob) return;
  useAppStore.getState().setLayoutBlob(blob);
  syncHandler?.(blob);
}

function schedulePersist() {
  if (applying) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    syncStore();
    saveLayout();
  }, 500);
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
function ensureAreaGroup(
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

function isValidBlob(value: unknown): value is LayoutBlob {
  if (!value || typeof value !== 'object') return false;
  const blob = value as Partial<LayoutBlob>;
  return blob.version === 1 && Boolean(blob.layout) && typeof blob.layout === 'object';
}

const KNOWN_COMPONENTS = new Set<string>([
  ...PANEL_IDS,
  EDITOR_FILE_COMPONENT,
  BROWSER_PAGE_COMPONENT,
  DOCUMENT_FILE_COMPONENT,
  LEGACY_PDF_FILE_COMPONENT,
  'pdf',
]);

type SerializedNode = {
  type?: string | undefined;
  data?: unknown | undefined;
  [key: string]: unknown;
};

/**
 * Drop panels whose component no longer exists (e.g. removed Overview /
 * Components panels in old saved layouts) from a serialized Dockview layout.
 * Returns a pruned copy, or null when nothing recognisable remains.
 */
function pruneSerializedLayout(layout: unknown): SerializedDockview | null {
  if (!layout || typeof layout !== 'object') return null;
  const source = structuredClone(layout) as {
    grid?: { root?: SerializedNode } | undefined;
    panels?: Record<string, { contentComponent?: string }>;
    floatingGroups?: Array<{
      data?: SerializedNode | undefined;
      grid?: unknown | undefined;
      position?: unknown | undefined;
    }>;
    popoutGroups?: Array<{ data?: SerializedNode | undefined; grid?: unknown | undefined }>;
    /** Secondary area: serialized edge group(s), group.views = panel ids. */
    edgeGroups?: Record<
      string,
      { group?: { views?: string[]; activeView?: string }; [key: string]: unknown } | undefined
    >;
    activeGroup?: string;
  };
  if (!source.panels || typeof source.panels !== 'object') return null;

  const kept = new Set<string>();
  for (const [id, panel] of Object.entries(source.panels)) {
    if (panel?.contentComponent && KNOWN_COMPONENTS.has(panel.contentComponent)) {
      kept.add(id);
    } else {
      delete source.panels[id];
    }
  }
  const hasEdgeGroups = Boolean(
    source.edgeGroups && Object.values(source.edgeGroups).some(Boolean),
  );
  // An empty secondary (no panels anywhere) is still a real layout: its
  // size/visibility must survive, so don't bail on zero kept panels.
  if (kept.size === 0 && !hasEdgeGroups) return null;

  // Grid leaves / floating groups hold `views: panelId[]`.
  const pruneNode = (node: SerializedNode | undefined): boolean => {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node.data)) {
      node.data = (node.data as SerializedNode[]).filter((child) => pruneNode(child));
      return (node.data as SerializedNode[]).length > 0;
    }
    const leaf = node.data as { views?: string[]; activeView?: string } | undefined;
    if (leaf && Array.isArray(leaf.views)) {
      leaf.views = leaf.views.filter((id) => kept.has(id));
      if (leaf.activeView && !leaf.views.includes(leaf.activeView)) {
        leaf.activeView = leaf.views[0];
      }
      return leaf.views.length > 0;
    }
    return false;
  };

  const rootOk = pruneNode(source.grid?.root);
  if (source.floatingGroups) {
    source.floatingGroups = source.floatingGroups.filter((group) => pruneNode(group.data));
  }
  // Pop-out windows were removed: convert saved popout groups to floating
  // groups so their panels come back in-app instead of a browser window.
  if (source.popoutGroups) {
    const converted = source.popoutGroups
      .filter((group) => pruneNode(group.data))
      .map((group, index) => ({
        data: group.data,
        grid: group.grid,
        position: { left: 120 + index * 32, top: 80 + index * 32, width: 720, height: 480 },
      }));
    source.floatingGroups = [...(source.floatingGroups ?? []), ...converted];
    delete source.popoutGroups;
  }
  // Panels only referenced by pruned-away groups would break fromJSON.
  const referenced = new Set<string>();
  const collect = (node: SerializedNode | undefined) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.data)) {
      for (const child of node.data as SerializedNode[]) collect(child);
      return;
    }
    const leaf = node.data as { views?: string[] } | undefined;
    for (const id of leaf?.views ?? []) referenced.add(id);
  };
  collect(source.grid?.root);
  for (const group of source.floatingGroups ?? []) collect(group.data);
  // Edge groups reference panels the same way; prune unknown views but
  // keep the entry itself (empty secondary retains size/visibility).
  for (const entry of Object.values(source.edgeGroups ?? {})) {
    const group = entry?.group;
    if (!group || !Array.isArray(group.views)) continue;
    group.views = group.views.filter((id) => kept.has(id));
    if (group.activeView && !group.views.includes(group.activeView)) {
      group.activeView = group.views[0];
    }
    for (const id of group.views) referenced.add(id);
  }
  for (const id of Object.keys(source.panels)) {
    if (!referenced.has(id)) delete source.panels[id];
  }
  if (!rootOk && referenced.size === 0 && !hasEdgeGroups) return null;
  return source as unknown as SerializedDockview;
}

/**
 * Reconcile an edge area after a layout load: the location setting
 * wins over wherever the blob's edge group was saved (move tabs there),
 * open intent comes from blob meta (old blobs: derived from the restored
 * edge group's visibility), and an open-but-empty area expands to its
 * hint instead of Dockview's collapsed strip.
 */
function reconcileArea(area: EdgeArea, meta: { open: boolean; size?: number } | undefined) {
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

function reconcileSecondary(blob: LayoutBlob) {
  // Panel first, then sidebar: if the blob/settings put both on the
  // same side, ensureAreaGroup's conflict rule flips the panel.
  reconcileArea(
    panelArea,
    blob.secondary && typeof blob.secondary === 'object' ? blob.secondary : undefined,
  );
  reconcileArea(
    sidebarArea,
    blob.secondarySidebar && typeof blob.secondarySidebar === 'object'
      ? blob.secondarySidebar
      : undefined,
  );
}

/**
 * Pre-fix blobs stored floating positions relative to the main area
 * (Dockview's overlay host was synced to the grid rect); the host is now
 * viewport-fixed (index.css), so positions are viewport coords. Offset
 * legacy positions by the main card's current rect so windows restore
 * where they were. Right/bottom anchors convert against the viewport.
 */
function migrateFloatingCoords(layout: SerializedDockview) {
  const card = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  if (!card) return;
  const groups = (
    layout as unknown as {
      floatingGroups?: Array<{ position?: Record<string, unknown> | undefined }>;
    }
  ).floatingGroups;
  for (const group of groups ?? []) {
    const position = group.position;
    if (!position) continue;
    if (typeof position.left === 'number') position.left += card.left;
    if (typeof position.top === 'number') position.top += card.top;
    if (typeof position.right === 'number') {
      position.right += window.innerWidth - card.right;
    }
    if (typeof position.bottom === 'number') {
      position.bottom += window.innerHeight - card.bottom;
    }
  }
}

/** Apply a layout blob; empty/corrupt blobs recover to an empty workspace. */
export function loadLayout(blob: unknown): boolean {
  if (!api || !isValidBlob(blob)) return false;
  if (!preservingWindowsMeta) setWindowsMeta(parseWindowsMeta(blob.windows));
  const pruned = pruneSerializedLayout(blob.layout);
  if (pruned && blob.floatingCoords !== 'viewport') migrateFloatingCoords(pruned);
  applying = true;
  try {
    if (!pruned) {
      // Nothing recognisable left (fresh/corrupt/removed panels only):
      // recover to the empty workspace instead of crashing.
      api.clear();
    } else {
      api.fromJSON(pruned);
    }
    reconcileSecondary(blob);
    retitlePanels();
    syncStore();
    return true;
  } catch {
    try {
      api.clear();
      syncStore();
    } catch {
      // Dockview itself is broken; leave whatever is on screen.
    }
    return false;
  } finally {
    applying = false;
  }
}

/** Reset = back to the empty workspace (the default layout). */
export function resetLayout() {
  if (!api) return;
  panelArea.wantedOpen = false;
  sidebarArea.wantedOpen = false;
  lastOpenTarget = null;
  applying = true;
  try {
    api.clear();
    // clear() keeps the edge groups registered (empty); hide them too.
    for (const area of [panelArea, sidebarArea]) {
      const group = areaGroup(area);
      const position = group ? groupPosition(group) : null;
      if (position) api.setEdgeGroupVisible(position, false);
    }
  } finally {
    applying = false;
  }
  syncStore();
  saveLayout();
}

/** Re-apply localised titles to open panels (after a language switch). */
export function retitlePanels() {
  if (!api) return;
  for (const panel of api.panels) {
    if (
      !pathFromPanelId(panel.id) &&
      !documentPathFromPanelId(panel.id) &&
      !panel.id.startsWith(BROWSER_PAGE_PREFIX) &&
      !panel.id.startsWith(SEARCH_EDITOR_PREFIX)
    )
      panel.api.setTitle(panelTitle(panel.id));
  }
}

function addPanel(
  id: PanelId,
  position?: Parameters<DockviewApi['addPanel']>[0]['position'] | undefined,
) {
  if (!api) return undefined;
  return api.addPanel({
    id,
    component: id,
    title: panelTitle(id),
    ...(position ? { position } : {}),
  });
}

/** Wire a ready Dockview instance: restore layout, mirror state, persist changes. */
export function initLayout(event: DockviewReadyEvent) {
  for (const disposable of disposables) disposable.dispose();
  disposables = [];
  lastOpenTarget = null;
  panelArea.wasOpen = false;
  sidebarArea.wasOpen = false;
  api = event.api;
  globalSlot.__dockflowApi = api;

  registerEditorOpener((path, options) => openFileInEditor(path, options));

  // Edge area locations come from settings (live changes via App effect).
  panelArea.setStore({ location: panelArea.settingLocation() });
  sidebarArea.setStore({ location: sidebarArea.settingLocation() });

  // Restore the remembered layout; with none/corrupt, start empty.
  const stored = useAppStore.getState().layoutBlob;
  if (!loadLayout(stored)) {
    applying = true;
    try {
      api.clear();
    } finally {
      applying = false;
    }
  }
  syncStore();

  // Start panel: only when nothing was remembered (empty default wins
  // unless a start panel is explicitly set in settings).
  if (api.panels.length === 0) {
    const startPanel = loadLocalSettings().values['general.startPanel'];
    if (startPanel === 'editor') {
      // Legacy Code start panel: Document app in code mode.
      try {
        localStorage.setItem(DOCUMENT_APP_MODE_KEY, 'code');
      } catch {
        // ignore
      }
      openPanel('document');
    } else if (
      typeof startPanel === 'string' &&
      startPanel !== 'none' &&
      (PANEL_IDS as readonly string[]).includes(startPanel)
    ) {
      openPanel(startPanel as PanelId);
    }
  }

  const onChange = () => {
    syncStore();
    schedulePersist();
  };
  disposables.push(
    api.onDidActivePanelChange(onChange),
    api.onDidAddPanel(onChange),
    api.onDidRemovePanel(onChange),
    api.onDidLayoutChange(onChange),
  );

  const onOpenDocument = (event: Event) => {
    const detail = (event as CustomEvent<{ path?: string; url?: string }>).detail;
    if (detail?.path) openDocumentFile(detail.path);
    else openPanel('document');
  };
  window.addEventListener('dockflow:open-document', onOpenDocument);
  window.addEventListener('dockflow:open-pdf', onOpenDocument);
  disposables.push({
    dispose: () => {
      window.removeEventListener('dockflow:open-document', onOpenDocument);
      window.removeEventListener('dockflow:open-pdf', onOpenDocument);
    },
  });

  // Flush the local copy synchronously before the tab goes away.
  const flush = () => saveLayout();
  window.addEventListener('beforeunload', flush);
  disposables.push({
    dispose: () => window.removeEventListener('beforeunload', flush),
  });
}

/** Record an editor tab on the recently-closed stack (Ctrl+Shift+T)
 * before it closes. Preview replacement bypasses this on purpose:
 * auto-closed previews are not user closes. */
function recordClosedEditor(panel: { id: string } | undefined) {
  if (!panel) return;
  const path = pathFromPanelId(panel.id);
  if (!path) return;
  const store = useAppStore.getState();
  store.setClosedFiles(pushClosedFile(store.closedFiles, path));
}

export function closePanelById(id: string) {
  recordClosedEditor(api?.getPanel(id));
  api?.getPanel(id)?.api.close();
  syncStore();
}

/** Pin/unpin a tab (own state: Dockview PinnedTabs is enterprise-only;
 * bulk-close operations spare pinned tabs, tab shows pin marker). Pinning an editor
 * tab also makes it permanent (ends preview state). */
export function togglePinPanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const pinnedSet = loadPinnedPanelIds();
  const next = !pinnedSet.has(id);
  if (next) pinnedSet.add(id);
  else pinnedSet.delete(id);
  savePinnedPanelIds();
  const path = pathFromPanelId(id);
  if (next && path) keepEditorTabOpen(path);
  syncStore();
  saveLayout();
}

/** Reopen the most recently closed editor (Ctrl+Shift+T), as a
 * permanent tab. No-op when the stack is empty/all open. */
export function reopenClosedEditor() {
  const store = useAppStore.getState();
  const { path, rest } = popClosedFile(store.closedFiles, new Set(store.openFiles));
  store.setClosedFiles(rest);
  if (path) openFileInEditor(path, { permanent: true });
}

/** Tab context-menu operations, all by panel id so right-clicking a
 * non-active tab acts on THAT tab, never the active one. */
export function activatePanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  revealPanel(panel);
  syncStore();
}

/** Focus the first editor group: activate its active panel. Edge
 * groups (secondary panel/sidebar) are not editor groups. */
export function focusFirstEditorGroup(): boolean {
  if (!api) return false;
  const group = api.groups.find((entry) => !areaOfGroup(entry) && entry.activePanel);
  if (!group?.activePanel) return false;
  group.activePanel.api.setActive();
  syncStore();
  return true;
}

/** Move the active panel into the secondary sidebar. Only plain
 * panel ids move; file/browser/document tabs stay where they are. */
export function moveActivePanelToSecondarySidebar(): boolean {
  const activeId = api?.activePanel?.id;
  if (!activeId || !(PANEL_IDS as readonly string[]).includes(activeId)) return false;
  openPanelInSecondarySidebar(activeId as PanelId);
  return true;
}

export function closeOtherPanels(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const pinned = loadPinnedPanelIds();
  const closable = new Set(
    closableTabIds(
      panel.group.panels.map((p) => p.id),
      pinned,
      id,
    ),
  );
  for (const other of [...panel.group.panels]) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  panel.api.setActive();
  syncStore();
}

export function closePanelsToRight(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const panels = panel.group.panels;
  const index = panels.findIndex((entry) => entry.id === id);
  const pinned = loadPinnedPanelIds();
  const closable = new Set(
    closableTabIds(
      panels.slice(index + 1).map((p) => p.id),
      pinned,
      id,
    ),
  );
  for (const other of panels.slice(index + 1)) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  syncStore();
}

/** Close every saved (clean, unpinned) editor tab in the group of the
 * tab `id` was invoked on. Dirty editors, pinned tabs and non-editor
 * panels stay; each closed editor joins the recently-closed stack. */
export function closeSavedPanels(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const dirtyPaths = new Set(
    Object.entries(useAppStore.getState().dirtyFiles)
      .filter(([, dirty]) => dirty)
      .map(([path]) => path),
  );
  const closable = new Set(
    savedClosableTabIds(
      panel.group.panels.map((p) => p.id),
      loadPinnedPanelIds(),
      dirtyPaths,
    ),
  );
  for (const other of [...panel.group.panels]) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  syncStore();
}

export function floatPanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel || panel.api.location.type === 'floating') return;
  api?.addFloatingGroup(panel, floatGeometry(panel.group));
  syncStore();
  saveLayout();
}

export function maximizePanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel || !api) return;
  if (api.hasMaximizedGroup()) {
    api.exitMaximizedGroup();
  } else {
    panel.api.setActive();
    api.maximizeGroup(panel);
  }
  syncStore();
}

export function splitPanelById(direction: 'right' | 'below', id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel || panel.group.panels.length <= 1) return false;
  const group = api.addGroup({ referencePanel: panel, direction });
  panel.api.moveTo({ group });
  panel.api.setActive();
  syncStore();
  return true;
}

/** Dockview position that lands a new tab inside `group` (empty
 * groups are referenced directly; there is no panel to anchor to). */
function withinGroup(group: DockGroup) {
  const reference = group.activePanel ?? group.panels[0];
  return reference
    ? { referencePanel: reference, direction: 'within' as const }
    : { referenceGroup: group, direction: 'within' as const };
}

/** Open (or move) a panel as a tab in a specific Dockview group.
 * An explicit group target in a collapsed/hidden edge area reopens
 * that area first, so the tab is never landed invisibly. */
export function openPanelInGroup(id: PanelId, group: { id: string }) {
  if (!api) return;
  const target = api.groups.find((entry) => entry.id === group.id);
  if (!target) {
    openPanel(id);
    return;
  }
  const targetArea = areaOfGroup(target);
  if (targetArea && areaState(targetArea) !== 'open') revealArea(targetArea);
  const existing = api.getPanel(id);
  if (existing) {
    existing.api.setTitle(panelTitle(id));
    if (existing.group.id !== target.id) {
      existing.api.moveTo({ group: target });
    }
    existing.api.setActive();
    syncStore();
    return;
  }
  addPanel(id, withinGroup(target));
  api.getPanel(id)?.api.setActive();
  syncStore();
}

/** Generic open: existing panels are revealed where they live; new
 * panels go to the last active area (see open-target doc above). */
export function openPanel(id: PanelId) {
  if (!api) return;
  const existing = api.getPanel(id);
  if (existing) {
    existing.api.setTitle(panelTitle(id));
    revealPanel(existing);
    syncStore();
    return;
  }
  const target = openTargetGroup();
  if (target) {
    addPanel(id, withinGroup(target));
    api.getPanel(id)?.api.setActive();
  } else {
    addPanel(id);
  }
  applyWindowRuleForPanel(id);
  syncStore();
}

/**
 * Split: with a panel id, open/move that panel into a new group in the given
 * direction from the active panel; without one, move the active panel itself
 * into a new group (no-op when it is alone in its group).
 */
export function splitPanel(direction: 'right' | 'below', id?: PanelId): boolean {
  if (!api) return false;
  const active = api.activePanel;
  if (id) {
    const existing = api.getPanel(id);
    if (!existing) {
      addPanel(id, active ? { referencePanel: active, direction } : undefined);
      syncStore();
      return true;
    }
    if (existing === active) return splitPanel(direction);
    const group = api.addGroup({
      referencePanel: active ?? existing,
      direction,
    });
    existing.api.moveTo({ group });
    existing.api.setActive();
    syncStore();
    return true;
  }
  if (!active) return false;
  if (active.group.panels.length <= 1) return false;
  const group = api.addGroup({ referencePanel: active, direction });
  active.api.moveTo({ group });
  active.api.setActive();
  syncStore();
  return true;
}

/**
 * Apply an editor group layout preset to the main grid: create the
 * preset's group slots (splitting from earlier slots per the preset
 * data), redistribute the grid panels across them in tab order, and
 * let the emptied surplus groups collapse away. Edge areas and
 * floating groups are untouched. Returns false when there is no grid
 * panel to arrange (an all-empty preset would be invisible anyway).
 */
export function applyEditorGroupLayout(id: EditorGroupLayoutId): boolean {
  const preset = editorGroupLayoutPreset(id);
  if (!api || !preset) return false;
  const gridGroups = api.groups.filter((group) => group.api.location.type === 'grid');
  const panels = gridGroups.flatMap((group) => group.panels);
  if (panels.length === 0) return false;
  const activeId = api.activePanel?.id;
  const first = gridGroups[0] ?? api.addGroup();
  const slots = [first];
  for (const slot of preset.slots.slice(1)) {
    const reference = slots[slot.from ?? 0] ?? first;
    slots.push(api.addGroup({ referenceGroup: reference, direction: slot.direction ?? 'right' }));
  }
  const distribution = distributePanels(
    panels.map((panel) => panel.id),
    slots.length,
  );
  distribution.forEach((panelIds, slotIndex) => {
    for (const panelId of panelIds) {
      const panel = api?.getPanel(panelId);
      if (panel && panel.group.id !== slots[slotIndex].id) {
        panel.api.moveTo({ group: slots[slotIndex] });
      }
    }
  });
  const active = activeId ? api.getPanel(activeId) : undefined;
  (active ?? panels[0])?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}

export function closeActivePanel() {
  const active = api?.activePanel;
  if (!active) return;
  recordClosedEditor(active);
  active.api.close();
  syncStore();
}

/** Initial floating-window geometry: near the source group, capped, and
 * clamped fully inside the viewport (positions are viewport coords). */
function floatGeometry(group: DockGroup) {
  const box = group.api.boundingBox;
  // boundingBox is relative to the Dockview root, not the viewport —
  // add the root's viewport offset or the window spawns shifted up/left
  // by the titlebar/sidebar (overlapping the titlebar).
  const root = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  const width = Math.min(720, Math.max(320, box?.width ?? 720), window.innerWidth - 32);
  const height = Math.min(480, Math.max(240, box?.height ?? 480), window.innerHeight - 32);
  const x = Math.min(
    Math.max(16, (root?.left ?? 0) + (box?.left ?? 120) + 24),
    window.innerWidth - width - 16,
  );
  const y = Math.min(
    Math.max(16, (root?.top ?? 0) + (box?.top ?? 80) + 24),
    window.innerHeight - height - 16,
  );
  return { x, y, width, height };
}

/**
 * Float a whole group from ANY area (main grid, either edge group, or
 * an existing floating group — the last is a no-op). Dockview's
 * addFloatingGroup silently early-returns for edge groups, so the
 * area's panels first move into a fresh main-grid group, which then
 * floats; the emptied area collapses + hides (intent cleared, like
 * its close button but without closing tabs).
 */
export function floatGroup(group: DockGroup) {
  if (!api || group.panels.length === 0) return;
  const location = group.api.location.type;
  if (location === 'floating') return;
  const geometry = floatGeometry(group);
  if (location !== 'edge') {
    api.addFloatingGroup(group, geometry);
  } else {
    const area = areaOfGroup(group) ?? panelArea;
    const position = groupPosition(group);
    const activeId = group.activePanel?.id;
    area.wantedOpen = false;
    const target = api.addGroup();
    for (const panel of [...group.panels]) {
      panel.api.moveTo({ group: target, skipSetActive: true });
    }
    api.addFloatingGroup(target, geometry);
    if (activeId) api.getPanel(activeId)?.api.setActive();
    const current = areaGroup(area);
    if (current && position) {
      current.api.collapse();
      api.setEdgeGroupVisible(position, false);
    }
  }
  syncStore();
  saveLayout();
}

export function floatActivePanel() {
  if (!api?.activePanel) return;
  if (api.activePanel.api.location.type === 'floating') return;
  api.addFloatingGroup(api.activePanel, floatGeometry(api.activePanel.group));
  syncStore();
  saveLayout();
}

export function maximizeActivePanel() {
  if (!api?.activePanel) return;
  if (api.hasMaximizedGroup()) {
    api.exitMaximizedGroup();
  } else {
    api.maximizeGroup(api.activePanel);
  }
  syncStore();
}

/** Keep the named editor tab open permanently (ends preview state). */
export function keepEditorTabOpen(path: string) {
  const store = useAppStore.getState();
  store.setPreviewFile(keepPreviewOpen(store.previewFile, path));
}

/** Open (or focus) the editor tab for a file. With `editor.previewTabs`
 * on (VS Code profile data), a non-permanent open reuses the single
 * preview slot: the previous clean preview tab closes and this file
 * shows italic until double-click / edit / Keep Open. */
export function openFileInEditor(path: string, options?: { permanent?: boolean }) {
  if (!api) return;
  const id = editorPanelId(path);
  const existing = api.getPanel(id);
  const store = useAppStore.getState();
  const decision = decidePreviewOpen({
    enabled: getSettingsValues()['editor.previewTabs'] === true,
    permanent: options?.permanent === true,
    currentPreview: store.previewFile,
    path,
    previewDirty: store.previewFile ? Boolean(store.dirtyFiles[store.previewFile]) : false,
    alreadyOpen: Boolean(existing),
  });
  store.setPreviewFile(decision.preview);
  if (decision.closePreview) {
    api.getPanel(editorPanelId(decision.closePreview))?.api.close();
  }
  if (existing) {
    existing.api.setTitle(path.split('/').pop() ?? path);
    revealPanel(existing);
    syncStore();
    return;
  }
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: EDITOR_FILE_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: path.split('/').pop() ?? path,
    params: { path },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}

/** Open (or focus) the Document tab for a file. */
export function openDocumentFile(path: string) {
  if (!api) return;
  const id = documentPanelId(path);
  const existing = api.getPanel(id) ?? api.getPanel(`pdf:${path}`);
  if (existing) {
    revealPanel(existing);
    syncStore();
    return;
  }
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: DOCUMENT_FILE_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: path.split('/').pop() ?? path,
    params: { path },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}

/**
 * Open a new search editor tab (VS Code §10). The spec travels in
 * Dockview params so the tab restores with the layout; the panel
 * mirrors edits to localStorage per panel id. Without a spec, the
 * context-lines default comes from
 * `search.searchEditor.defaultNumberOfContextLines`.
 */
export function openSearchEditor(spec?: Partial<SearchEditorSpec>) {
  if (!api) return;
  const setting = getSettingsValues()['search.searchEditor.defaultNumberOfContextLines'];
  const normalized = normalizeSearchEditorSpec(
    spec ?? {},
    typeof setting === 'number' && Number.isFinite(setting) ? setting : 1,
  );
  const id = `${SEARCH_EDITOR_PREFIX}${crypto.randomUUID()}`;
  const target = openTargetGroup();
  api.addPanel({
    id,
    component: SEARCH_EDITOR_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: searchEditorTitle(normalized),
    params: { spec: normalized },
    ...(target ? { position: withinGroup(target) } : {}),
  });
  syncStore();
}

// --- desktop window manager -------------------------------------------------
// Tiled and floating windows are peers (docs/plans/desktop-tiling.md):
// a window is a Dockview group; mode is grid (tiled), floating, edge
// area, or minimized. Pure geometry lives in src/lib/window-manager/.

let windowsMeta: WindowsMeta = defaultWindowsMeta();
let preservingWindowsMeta = false;
const windowsListeners = new Set<() => void>();

function setWindowsMeta(next: WindowsMeta) {
  windowsMeta = next;
  for (const listener of windowsListeners) listener();
}

export function getWindowsMeta(): WindowsMeta {
  return windowsMeta;
}

export function useWindowsMeta(): WindowsMeta {
  return useSyncExternalStore(
    (listener) => {
      windowsListeners.add(listener);
      return () => windowsListeners.delete(listener);
    },
    getWindowsMeta,
    getWindowsMeta,
  );
}

export interface WindowInfo {
  groupId: string;
  panelIds: string[];
  activePanelId: string | null;
  mode: WindowMode;
  rect: WindowRect | null;
  alwaysOnTop: boolean;
  sticky: boolean;
  scratchpad: boolean;
}

function mainCardRect(): WindowRect {
  const card = document.querySelector('.dockflow-main-card')?.getBoundingClientRect();
  return card
    ? { x: card.left, y: card.top, width: card.width, height: card.height }
    : { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
}

function viewportRect(): WindowRect {
  return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
}

function groupRect(group: DockGroup): WindowRect | null {
  const box = group.api.boundingBox;
  if (!box) return null;
  const card = mainCardRect();
  return { x: card.x + box.left, y: card.y + box.top, width: box.width, height: box.height };
}

function groupMode(group: DockGroup): WindowMode {
  const type = group.api.location.type;
  return type === 'floating' ? 'floating' : type === 'edge' ? 'edge' : 'tiled';
}

export function listWindows(): WindowInfo[] {
  if (!api) return [];
  const windows = api.groups
    .filter((group) => group.panels.length > 0)
    .map((group) => ({
      groupId: group.id,
      panelIds: group.panels.map((panel) => panel.id),
      activePanelId: group.activePanel?.id ?? null,
      mode: groupMode(group),
      rect: groupRect(group),
      alwaysOnTop: group.panels.some((panel) => windowsMeta.alwaysOnTop.includes(panel.id)),
      sticky: group.panels.some((panel) => windowsMeta.sticky.includes(panel.id)),
      scratchpad: group.panels.some((panel) =>
        windowsMeta.scratchpad.some((entry) => entry.panelId === panel.id),
      ),
    }));
  for (const minimized of windowsMeta.minimized) {
    if (!windows.some((entry) => entry.panelIds.includes(minimized.panelId))) {
      windows.push({
        groupId: `minimized:${minimized.panelId}`,
        panelIds: [minimized.panelId],
        activePanelId: minimized.panelId,
        mode: 'minimized',
        rect: minimized.rect,
        alwaysOnTop: windowsMeta.alwaysOnTop.includes(minimized.panelId),
        sticky: windowsMeta.sticky.includes(minimized.panelId),
        scratchpad: windowsMeta.scratchpad.some((entry) => entry.panelId === minimized.panelId),
      });
    }
  }
  for (const entry of windowsMeta.scratchpad) {
    if (!windows.some((item) => item.panelIds.includes(entry.panelId))) {
      windows.push({
        groupId: `scratchpad:${entry.panelId}`,
        panelIds: [entry.panelId],
        activePanelId: entry.panelId,
        mode: 'minimized',
        rect: entry.rect,
        alwaysOnTop: windowsMeta.alwaysOnTop.includes(entry.panelId),
        sticky: windowsMeta.sticky.includes(entry.panelId),
        scratchpad: true,
      });
    }
  }
  return windows;
}

function windowGap(): number {
  const value = getSettingsValues()['general.windowGap'];
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

function mainStackRatio(): number {
  const value = getSettingsValues()['general.mainStackRatio'];
  return typeof value === 'number' && Number.isFinite(value) ? value / 100 : 0.55;
}

/**
 * Apply a tiling layout to the tiled (grid) windows. Floating and edge
 * windows are peers and stay untouched. With `tileAllPanels`, tab
 * stacks first split into one window per panel.
 */
export function applyTilingLayout(layout: TilingLayoutId, tileAllPanels = false): boolean {
  // Record the choice first (workspace meta + general.tilingLayout
  // setting stay in sync) even when there is nothing to tile yet, so
  // the next tile/palette command uses the chosen layout.
  setWindowsMeta({
    ...windowsMeta,
    tilingLayout: layout,
    workspaces: windowsMeta.workspaces.map((slot) =>
      slot.id === windowsMeta.activeWorkspaceId ? { ...slot, tilingLayout: layout } : slot,
    ),
  });
  if (getSettingsValues()['general.tilingLayout'] !== layout) {
    updateSettingsValues({ 'general.tilingLayout': layout });
  }
  if (!api) return false;
  const gridGroups = api.groups.filter(
    (group) => group.api.location.type === 'grid' && group.panels.length > 0,
  );
  if (gridGroups.length === 0) return false;
  const activeId = api.activePanel?.id;
  const windows: string[][] = tileAllPanels
    ? gridGroups.flatMap((group) => group.panels.map((panel) => [panel.id]))
    : gridGroups.map((group) => group.panels.map((panel) => panel.id));

  if (layout === 'monocle') {
    const target = gridGroups[0];
    for (const panelIds of windows.slice(1)) {
      for (const panelId of panelIds) {
        api.getPanel(panelId)?.api.moveTo({ group: target, skipSetActive: true });
      }
    }
  } else {
    const tree = tilingSplitTree(layout, windows.length);
    const slots: DockGroup[] = [gridGroups[0]];
    for (const slot of tree.slice(1)) {
      const reference = slots[slot.from ?? 0] ?? slots[0];
      slots.push(api.addGroup({ referenceGroup: reference, direction: slot.direction ?? 'right' }));
    }
    windows.forEach((panelIds, index) => {
      for (const panelId of panelIds) {
        const panel = api?.getPanel(panelId);
        if (panel && panel.group.id !== slots[index].id) {
          panel.api.moveTo({ group: slots[index], skipSetActive: true });
        }
      }
    });
    const rects = computeTilingRects(
      layout,
      windows.length,
      mainCardRect(),
      windowGap(),
      mainStackRatio(),
    );
    // Size after moves settle; Dockview clamps to available space.
    requestAnimationFrame(() => {
      slots.forEach((slot, index) => {
        const rect = rects[index];
        if (rect) slot.api.setSize({ width: rect.width, height: rect.height });
      });
      syncStore();
      saveLayout();
    });
  }
  const active = activeId ? api.getPanel(activeId) : undefined;
  active?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}

export function cycleTilingLayout(): TilingLayoutId {
  const index = TILING_LAYOUTS.findIndex((entry) => entry.id === windowsMeta.tilingLayout);
  const next = TILING_LAYOUTS[(index + 1) % TILING_LAYOUTS.length].id;
  applyTilingLayout(next);
  return next;
}

export function equalizeSplits(): boolean {
  return applyTilingLayout(windowsMeta.tilingLayout);
}

// Editing general.tilingLayout in Settings re-tiles immediately;
// applyTilingLayout writes the setting back when a command changes
// it. tilingLayoutToApply guards startup (restored layout wins) and
// the write-back loop.
let lastTilingSetting: unknown = getSettingsValues()['general.tilingLayout'];
subscribeSettings(() => {
  const next = getSettingsValues()['general.tilingLayout'];
  const toApply = tilingLayoutToApply(lastTilingSetting, next, windowsMeta.tilingLayout);
  lastTilingSetting = next;
  if (toApply) applyTilingLayout(toApply);
});

function activeWindowIndex(windows: WindowInfo[]): number {
  const activeId = api?.activePanel?.id;
  const index = windows.findIndex((entry) => entry.panelIds.includes(activeId ?? ''));
  return Math.max(index, 0);
}

/** Directional focus across tiled, floating and edge windows alike. */
export function focusWindowDirection(direction: Direction): boolean {
  if (!api) return false;
  const windows = listWindows().filter((entry) => entry.mode !== 'minimized');
  const from = activeWindowIndex(windows);
  const target = directionalNeighbor(
    windows.map((entry) => entry.rect),
    from,
    direction,
  );
  const panelId = target >= 0 ? windows[target].activePanelId : null;
  if (!panelId) return false;
  activatePanelById(panelId);
  raiseFloatingWindow(panelId);
  return true;
}

/** Swap the active window's panels with its directional neighbour's. */
export function swapWindowDirection(direction: Direction): boolean {
  if (!api) return false;
  const windows = listWindows().filter((entry) => entry.mode !== 'minimized');
  const from = activeWindowIndex(windows);
  const targetIndex = directionalNeighbor(
    windows.map((entry) => entry.rect),
    from,
    direction,
  );
  if (targetIndex < 0) return false;
  const source = api.groups.find((group) => group.id === windows[from].groupId);
  const target = api.groups.find((group) => group.id === windows[targetIndex].groupId);
  if (!source || !target || source === target) return false;
  const sourcePanels = [...source.panels];
  const targetPanels = [...target.panels];
  const activeId = api.activePanel?.id;
  for (const panel of sourcePanels) panel.api.moveTo({ group: target, skipSetActive: true });
  for (const panel of targetPanels) panel.api.moveTo({ group: source, skipSetActive: true });
  if (activeId) api.getPanel(activeId)?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}

/** Grow/shrink the active window: tiled split, or floating rect. */
export function resizeActiveWindow(direction: Direction, step = 48): boolean {
  const panel = api?.activePanel;
  if (!api || !panel) return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  if (panel.api.location.type === 'floating') {
    const next = resizeWindowRect(rect, direction, step, viewportRect());
    api.addFloatingGroup(panel, next);
    setWindowsMeta({
      ...windowsMeta,
      floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: next },
    });
    applyAlwaysOnTop();
  } else {
    const horizontal = direction === 'left' || direction === 'right';
    const sign = direction === 'right' || direction === 'down' ? 1 : -1;
    panel.group.api.setSize(
      horizontal
        ? { width: Math.max(160, rect.width + sign * step) }
        : { height: Math.max(120, rect.height + sign * step) },
    );
  }
  syncStore();
  schedulePersist();
  return true;
}

/** Move the active floating window by keyboard (clamped on-screen). */
export function moveActiveWindow(direction: Direction, step = 48): boolean {
  const panel = api?.activePanel;
  if (!api || !panel || panel.api.location.type !== 'floating') return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  const next = moveWindowRect(rect, direction, step, viewportRect());
  api.addFloatingGroup(panel, next);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: next },
  });
  applyAlwaysOnTop();
  syncStore();
  schedulePersist();
  return true;
}

/** Swap two windows' panels (drag tiled header onto another window). */
export function swapWindowsByPanelId(sourcePanelId: string, targetPanelId: string): boolean {
  if (!api || sourcePanelId === targetPanelId) return false;
  const source = api.getPanel(sourcePanelId)?.group;
  const target = api.getPanel(targetPanelId)?.group;
  if (!source || !target || source === target) return false;
  const sourcePanels = [...source.panels];
  const targetPanels = [...target.panels];
  for (const panel of sourcePanels) panel.api.moveTo({ group: target, skipSetActive: true });
  for (const panel of targetPanels) panel.api.moveTo({ group: source, skipSetActive: true });
  api.getPanel(sourcePanelId)?.api.setActive();
  syncStore();
  saveLayout();
  return true;
}

function rememberFloatGeometry(panelId: string) {
  const panel = api?.getPanel(panelId);
  if (panel?.api.location.type !== 'floating') return;
  const rect = groupRect(panel.group);
  if (rect) {
    setWindowsMeta({
      ...windowsMeta,
      floatGeometry: { ...windowsMeta.floatGeometry, [panelId]: rect },
    });
  }
}

/** Tile ⇄ float toggle preserving the other mode's geometry. */
export function toggleFloatPanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  if (panel.api.location.type === 'floating') {
    rememberFloatGeometry(id);
    const target =
      api.groups.find(
        (group) => group.api.location.type === 'grid' && group.id !== panel.group.id,
      ) ?? api.addGroup();
    panel.api.moveTo({ group: target });
    panel.api.setActive();
  } else {
    const remembered = windowsMeta.floatGeometry[id];
    const geometry = remembered
      ? clampWindowRect(remembered, viewportRect())
      : floatGeometry(panel.group);
    if (panel.api.location.type === 'edge') {
      floatGroup(panel.group);
      const floated = api.getPanel(id);
      if (floated && remembered) {
        api.addFloatingGroup(floated, {
          x: geometry.x,
          y: geometry.y,
          width: geometry.width,
          height: geometry.height,
        });
      }
    } else {
      api.addFloatingGroup(panel, {
        x: geometry.x,
        y: geometry.y,
        width: geometry.width,
        height: geometry.height,
      });
    }
    panel.api.setActive();
    applyAlwaysOnTop();
  }
  syncStore();
  saveLayout();
  return true;
}

export function toggleFloatActivePanel(): boolean {
  const id = api?.activePanel?.id;
  return id ? toggleFloatPanelById(id) : false;
}

/** Snap a window to a zone; tiled windows float first (peers). */
export function snapPanelById(id: string, zone: SnapZone): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const rect = snapRect(zone, viewportRect(), windowGap());
  if (panel.api.location.type === 'edge') floatGroup(panel.group);
  api.addFloatingGroup(panel, rect);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [id]: rect },
  });
  panel.api.setActive();
  applyAlwaysOnTop();
  syncStore();
  saveLayout();
  return true;
}

export function snapActivePanel(zone: SnapZone): boolean {
  const id = api?.activePanel?.id;
  return id ? snapPanelById(id, zone) : false;
}

/** Picture-in-picture: small floating window, bottom-right, on top. */
export function pictureInPicturePanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const area = viewportRect();
  const width = Math.min(420, Math.round(area.width * 0.32));
  const height = Math.round((width * 9) / 16) + 36;
  const rect = {
    x: area.x + area.width - width - 16,
    y: area.y + area.height - height - 16,
    width,
    height,
  };
  if (panel.api.location.type === 'edge') floatGroup(panel.group);
  api.addFloatingGroup(panel, rect);
  if (!windowsMeta.alwaysOnTop.includes(id)) {
    setWindowsMeta({ ...windowsMeta, alwaysOnTop: [...windowsMeta.alwaysOnTop, id] });
  }
  panel.api.setActive();
  applyAlwaysOnTop();
  syncStore();
  saveLayout();
  return true;
}

function floatingElements(): HTMLElement[] {
  return [
    ...document.querySelectorAll<HTMLElement>('.dv-floating-overlay-host .dv-resize-container'),
  ];
}

let floatingZCounter = 41;

/** Raise a floating window above its floating peers. */
export function raiseFloatingWindow(panelId: string) {
  const panel = api?.getPanel(panelId);
  if (panel?.api.location.type !== 'floating') return;
  const floating = (api?.groups ?? []).filter((group) => group.api.location.type === 'floating');
  const index = floating.findIndex((group) => group.id === panel.group.id);
  const element = floatingElements()[index];
  if (element) element.style.zIndex = String(++floatingZCounter);
  applyAlwaysOnTop();
}

function applyAlwaysOnTop() {
  if (!api) return;
  const floating = api.groups.filter((group) => group.api.location.type === 'floating');
  const elements = floatingElements();
  floating.forEach((group, index) => {
    const element = elements[index];
    if (!element) return;
    const onTop = group.panels.some((panel) => windowsMeta.alwaysOnTop.includes(panel.id));
    element.dataset.alwaysOnTop = onTop ? 'true' : 'false';
    if (onTop) element.style.zIndex = '49';
  });
}

export function toggleAlwaysOnTopById(id: string): boolean {
  const onTop = windowsMeta.alwaysOnTop.includes(id);
  setWindowsMeta({
    ...windowsMeta,
    alwaysOnTop: onTop
      ? windowsMeta.alwaysOnTop.filter((entry) => entry !== id)
      : [...windowsMeta.alwaysOnTop, id],
  });
  applyAlwaysOnTop();
  saveLayout();
  return !onTop;
}

/** Running minimize/restore animations, by panel id (cancel on reverse). */
const windowMinimizeAnimations = new Map<string, Animation>();

/** Minimize motion choice from settings; reduced motion always wins. */
function windowMinimizeMotion() {
  const values = getSettingsValues();
  const osReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    effect: resolveWindowMinimizeEffect(values['appearance.windowMinimizeEffect']),
    intoIcon: values['general.pinnedDockMinimizeIntoIcon'] !== false,
    motionAllowed: motionAllowsAnimation(
      resolveMotionPreference(values['appearance.motion'], osReduced),
    ),
  };
}

function floatingElementForPanel(id: string): HTMLElement | undefined {
  const floating = (api?.groups ?? []).filter((group) => group.api.location.type === 'floating');
  const index = floating.findIndex((group) => group.panels.some((entry) => entry.id === id));
  return floatingElements()[index];
}

/**
 * Minimize: float (if tiled), play the minimize effect into the
 * pinned icon, then hide; restore returns mode+geometry with the
 * effect in reverse. State changes immediately; only the element
 * hide/show waits for the animation (docs/plans/styling-minimize-effect.md).
 */
export function minimizePanelById(id: string): boolean {
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  const mode = panel.api.location.type === 'floating' ? 'floating' : 'tiled';
  const rect = groupRect(panel.group);
  if (mode === 'tiled') toggleFloatPanelById(id);
  rememberFloatGeometry(id);
  const element = floatingElementForPanel(id);
  setWindowsMeta({
    ...windowsMeta,
    minimized: [
      ...windowsMeta.minimized.filter((entry) => entry.panelId !== id),
      { panelId: id, mode, rect },
    ],
  });
  syncStore();
  saveLayout();
  windowMinimizeAnimations.get(id)?.cancel();
  windowMinimizeAnimations.delete(id);
  if (!element) return true;
  const animation = animateWindowMinimize({
    element,
    panelId: id,
    direction: 'minimize',
    ...windowMinimizeMotion(),
    onDone: () => {
      windowMinimizeAnimations.delete(id);
      // A restore during the animation owns the element now.
      if (windowsMeta.minimized.some((entry) => entry.panelId === id)) {
        element.style.display = 'none';
      }
    },
  });
  if (animation) windowMinimizeAnimations.set(id, animation);
  return true;
}

export function restoreMinimizedPanel(id: string): boolean {
  const entry = windowsMeta.minimized.find((item) => item.panelId === id);
  if (!entry) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((item) => item.panelId !== id),
  });
  const panel = api?.getPanel(id);
  if (!panel) {
    openPanelByWindowId(id);
    return true;
  }
  const element = floatingElementForPanel(id);
  windowMinimizeAnimations.get(id)?.cancel();
  windowMinimizeAnimations.delete(id);
  if (element) element.style.display = '';
  panel.api.setActive();
  raiseFloatingWindow(id);
  syncStore();
  saveLayout();
  const finishRestore = () => {
    windowMinimizeAnimations.delete(id);
    // A minimize during the animation owns the element now.
    if (windowsMeta.minimized.some((item) => item.panelId === id)) return;
    if (entry.mode === 'tiled' && panel.api.location.type === 'floating') {
      toggleFloatPanelById(id);
      syncStore();
      saveLayout();
    }
  };
  if (!element) {
    finishRestore();
    return true;
  }
  const animation = animateWindowMinimize({
    element,
    panelId: id,
    direction: 'restore',
    ...windowMinimizeMotion(),
    onDone: finishRestore,
  });
  if (animation) windowMinimizeAnimations.set(id, animation);
  return true;
}

function openPanelByWindowId(id: string) {
  const path = pathFromPanelId(id);
  if (path) openFileInEditor(path, { permanent: true });
  else if (id === 'editor') {
    try {
      localStorage.setItem(DOCUMENT_APP_MODE_KEY, 'code');
    } catch {
      // ignore
    }
    openPanel('document');
  } else if ((PANEL_IDS as readonly string[]).includes(id)) openPanel(id as PanelId);
}

// --- workspaces -------------------------------------------------------------

function strippedBlob(): LayoutBlob | null {
  const blob = currentBlob();
  if (!blob) return null;
  const { windows: _windows, ...rest } = blob;
  return rest;
}

export function createWorkspace(): string {
  const slot = nextWorkspace(windowsMeta);
  setWindowsMeta({ ...windowsMeta, workspaces: [...windowsMeta.workspaces, slot] });
  switchWorkspace(slot.id);
  return slot.id;
}

export function switchWorkspace(id: string): boolean {
  if (!api || id === windowsMeta.activeWorkspaceId) return false;
  const target = windowsMeta.workspaces.find((slot) => slot.id === id);
  if (!target) return false;
  const current = strippedBlob();
  const workspaces = windowsMeta.workspaces.map((slot) =>
    slot.id === windowsMeta.activeWorkspaceId
      ? { ...slot, blob: current, tilingLayout: windowsMeta.tilingLayout }
      : slot,
  );
  const openIds = [
    ...(api?.groups ?? []).flatMap((group) => group.panels.map((panel) => panel.id)),
    ...windowsMeta.minimized.map((entry) => entry.panelId),
  ];
  const pending = [
    ...new Set([...target.pendingPanels, ...stickyPanelsToCarry(windowsMeta.sticky, openIds)]),
  ];
  setWindowsMeta({
    ...windowsMeta,
    workspaces: workspaces.map((slot) => (slot.id === id ? { ...slot, pendingPanels: [] } : slot)),
    activeWorkspaceId: id,
    tilingLayout: target.tilingLayout,
    minimized: [],
  });
  preservingWindowsMeta = true;
  try {
    if (target.blob && isValidBlob(target.blob)) loadLayout(target.blob);
    else resetLayout();
  } finally {
    preservingWindowsMeta = false;
  }
  for (const panelId of pending) openPanelByWindowId(panelId);
  applyAlwaysOnTop();
  syncStore();
  saveLayout();
  return true;
}

export function switchWorkspaceByIndex(index: number): boolean {
  const slot = windowsMeta.workspaces[index];
  return slot ? switchWorkspace(slot.id) : false;
}

export function deleteWorkspace(id: string): boolean {
  if (!canDeleteWorkspace(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    workspaces: windowsMeta.workspaces.filter((slot) => slot.id !== id),
    // Rules pointing at the deleted workspace lose it, never retarget.
    rules: windowsMeta.rules.map((rule) =>
      rule.workspaceId === id ? { ...rule, workspaceId: undefined } : rule,
    ),
  });
  saveLayout();
  return true;
}

/** Rename a workspace (id unchanged, so rules/pending stay valid). */
export function renameWorkspace(id: string, name: string): boolean {
  const workspaces = renameWorkspaceSlot(windowsMeta.workspaces, id, name);
  if (!workspaces) return false;
  setWindowsMeta({ ...windowsMeta, workspaces });
  saveLayout();
  return true;
}

/** Reorder a workspace one step (switch-by-number follows order). */
export function reorderWorkspace(id: string, delta: -1 | 1): boolean {
  const workspaces = moveWorkspaceSlot(windowsMeta.workspaces, id, delta);
  if (!workspaces) return false;
  setWindowsMeta({ ...windowsMeta, workspaces });
  saveLayout();
  return true;
}

/** Switch to the next/previous workspace, wrapping around. */
export function switchAdjacentWorkspace(delta: -1 | 1): boolean {
  const id = adjacentWorkspaceId(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, delta);
  return id ? switchWorkspace(id) : false;
}

/** Move a panel to the adjacent workspace and follow it there. */
export function movePanelToAdjacentWorkspace(id: string, delta: -1 | 1): boolean {
  const target = adjacentWorkspaceId(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, delta);
  if (!target || !movePanelToWorkspace(id, target)) return false;
  return switchWorkspace(target);
}

// --- floating arrangement (slice 4) ----------------------------------------

function floatingGroups(): DockGroup[] {
  return (api?.groups ?? []).filter(
    (group) => group.api.location.type === 'floating' && group.panels.length > 0,
  );
}

function placeFloatingGroup(group: DockGroup, rect: WindowRect) {
  const panel = group.activePanel ?? group.panels[0];
  if (!api || !panel) return;
  api.addFloatingGroup(group, rect);
  setWindowsMeta({
    ...windowsMeta,
    floatGeometry: { ...windowsMeta.floatGeometry, [panel.id]: rect },
  });
}

/** Cascade every floating window diagonally; tiled peers untouched. */
export function cascadeFloatingWindows(): boolean {
  const groups = floatingGroups().filter(
    (group) =>
      !group.panels.some((panel) =>
        windowsMeta.minimized.some((entry) => entry.panelId === panel.id),
      ),
  );
  if (groups.length === 0) return false;
  const rects = cascadeRects(
    groups.map((group) => groupRect(group) ?? { x: 0, y: 0, width: 640, height: 480 }),
    viewportRect(),
  );
  groups.forEach((group, index) => {
    placeFloatingGroup(group, rects[index]);
  });
  const activeId = api?.activePanel?.id;
  if (activeId) raiseFloatingWindow(activeId);
  applyAlwaysOnTop();
  syncStore();
  saveLayout();
  return true;
}

/** Centre the active floating window in the viewport. */
export function centreActiveFloatingWindow(): boolean {
  const panel = api?.activePanel;
  if (!api || !panel || panel.api.location.type !== 'floating') return false;
  const rect = groupRect(panel.group);
  if (!rect) return false;
  placeFloatingGroup(panel.group, centreRect(rect, viewportRect()));
  panel.api.setActive();
  raiseFloatingWindow(panel.id);
  applyAlwaysOnTop();
  syncStore();
  saveLayout();
  return true;
}

/** Cycle focus through floating windows (alt-tab for floaters). */
export function cycleFloatingWindow(delta: -1 | 1): boolean {
  const groups = floatingGroups();
  if (groups.length === 0) return false;
  const activeGroupId = api?.activePanel?.group.id;
  const current = groups.findIndex((group) => group.id === activeGroupId);
  const target = groups[cycleIndex(groups.length, current, delta)];
  const panel = target?.activePanel ?? target?.panels[0];
  if (!panel) return false;
  panel.api.setActive();
  raiseFloatingWindow(panel.id);
  syncStore();
  return true;
}

/** Move a window's panel to another workspace (opens there on arrival). */
export function movePanelToWorkspace(id: string, workspaceId: string): boolean {
  const panel = api?.getPanel(id);
  if (!panel || workspaceId === windowsMeta.activeWorkspaceId) return false;
  if (!windowsMeta.workspaces.some((slot) => slot.id === workspaceId)) return false;
  setWindowsMeta({
    ...windowsMeta,
    workspaces: windowsMeta.workspaces.map((slot) =>
      slot.id === workspaceId
        ? { ...slot, pendingPanels: [...new Set([...slot.pendingPanels, id])] }
        : slot,
    ),
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
  });
  panel.api.close();
  syncStore();
  saveLayout();
  return true;
}

// --- desktop ops (slice 5) --------------------------------------------------

/** Toggle sticky: the panel follows across workspaces. */
export function toggleStickyPanelById(id: string): boolean {
  const sticky = toggleStickyPanel(windowsMeta.sticky, id);
  setWindowsMeta({ ...windowsMeta, sticky });
  saveLayout();
  return sticky.includes(id);
}

/** Show desktop: minimize every visible window; press again to restore. */
export function toggleShowDesktop(): boolean {
  if (!api) return false;
  const visible = listWindows()
    .filter((entry) => entry.mode !== 'minimized' && entry.mode !== 'edge')
    .flatMap((entry) => entry.panelIds);
  const plan = showDesktopPlan(
    visible,
    windowsMeta.minimized.map((entry) => entry.panelId),
    windowsMeta.showDesktopRestore,
  );
  if (plan.minimize.length === 0 && plan.restore.length === 0) return false;
  setWindowsMeta({ ...windowsMeta, showDesktopRestore: plan.nextRestoreList });
  for (const id of plan.minimize) minimizePanelById(id);
  for (const id of plan.restore) restoreMinimizedPanel(id);
  // Minimize/restore rewrite meta; re-assert the restore list.
  setWindowsMeta({ ...windowsMeta, showDesktopRestore: plan.nextRestoreList });
  syncStore();
  saveLayout();
  return true;
}

/** Duplicate the active workspace (same layout) and switch to the copy. */
export function duplicateActiveWorkspace(): string | null {
  const slot = nextWorkspace(windowsMeta);
  const workspaces = duplicateWorkspaceSlot(
    windowsMeta.workspaces,
    windowsMeta.activeWorkspaceId,
    slot.id,
    strippedBlob(),
  );
  if (!workspaces) return null;
  setWindowsMeta({ ...windowsMeta, workspaces });
  switchWorkspace(slot.id);
  return slot.id;
}

/** Arrange floating windows in a grid filling the viewport. */
export function arrangeFloatingGrid(): boolean {
  const groups = floatingGroups().filter(
    (group) =>
      !group.panels.some((panel) =>
        windowsMeta.minimized.some((entry) => entry.panelId === panel.id),
      ),
  );
  if (groups.length === 0) return false;
  const rects = floatingGridRects(groups.length, viewportRect(), Math.max(8, windowGap()));
  groups.forEach((group, index) => {
    placeFloatingGroup(group, rects[index]);
  });
  const activeId = api?.activePanel?.id;
  if (activeId) raiseFloatingWindow(activeId);
  applyAlwaysOnTop();
  syncStore();
  saveLayout();
  return true;
}

// --- scratchpad / special workspace (slice 6) -------------------------------

/** Hide a shown scratchpad panel, keeping its entry + geometry. */
function hideScratchpadPanel(id: string): boolean {
  const panel = api?.getPanel(id);
  const rect = panel ? groupRect(panel.group) : null;
  if (panel && !minimizePanelById(id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
    scratchpad: setScratchpadShown(windowsMeta.scratchpad, id, false, rect ?? undefined),
  });
  syncStore();
  saveLayout();
  return true;
}

/** Show a scratchpad panel as a centred floating peer. */
export function showScratchpadPanel(id: string): boolean {
  const entry = windowsMeta.scratchpad.find((item) => item.panelId === id);
  if (!entry) return false;
  if (!api?.getPanel(id)) openPanelByWindowId(id);
  const panel = api?.getPanel(id);
  if (!api || !panel) return false;
  if (panel.api.location.type !== 'floating') toggleFloatPanelById(id);
  const floated = api.getPanel(id);
  if (!floated) return false;
  const floating = api.groups.filter((group) => group.api.location.type === 'floating');
  const index = floating.findIndex((group) => group.panels.some((item) => item.id === id));
  const element = floatingElements()[index];
  if (element) element.style.display = '';
  const rect = scratchpadRect(entry.rect, viewportRect());
  placeFloatingGroup(floated.group, rect);
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((item) => item.panelId !== id),
    scratchpad: setScratchpadShown(windowsMeta.scratchpad, id, true, rect),
  });
  floated.api.setActive();
  raiseFloatingWindow(id);
  applyAlwaysOnTop();
  syncStore();
  saveLayout();
  return true;
}

/**
 * Send a panel to the scratchpad: it hides away and toggles back over
 * any workspace. Sending a shown scratchpad panel hides it again.
 */
export function sendPanelToScratchpad(id: string): boolean {
  const existing = windowsMeta.scratchpad.find((entry) => entry.panelId === id);
  if (existing?.shown) return hideScratchpadPanel(id);
  const panel = api?.getPanel(id);
  const minimized = windowsMeta.minimized.find((entry) => entry.panelId === id);
  if (!panel && !minimized) return false;
  const rect = panel ? groupRect(panel.group) : (minimized?.rect ?? null);
  if (panel && !minimizePanelById(id)) return false;
  setWindowsMeta({
    ...windowsMeta,
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
    scratchpad: sendToScratchpad(windowsMeta.scratchpad, id, rect),
  });
  syncStore();
  saveLayout();
  return true;
}

/**
 * Toggle the scratchpad: hide shown entries, else show the
 * longest-waiting hidden one (repeated toggles cycle through all).
 */
export function toggleScratchpad(): boolean {
  const plan = scratchpadTogglePlan(windowsMeta.scratchpad);
  if (!plan.show && plan.hide.length === 0) return false;
  setWindowsMeta({ ...windowsMeta, scratchpad: plan.entries });
  if (plan.show) return showScratchpadPanel(plan.show);
  for (const id of plan.hide) hideScratchpadPanel(id);
  return true;
}

/** Remove a panel from the scratchpad, back to a normal window. */
export function removePanelFromScratchpad(id: string): boolean {
  if (!windowsMeta.scratchpad.some((entry) => entry.panelId === id)) return false;
  setWindowsMeta({ ...windowsMeta, scratchpad: removeFromScratchpad(windowsMeta.scratchpad, id) });
  syncStore();
  saveLayout();
  return true;
}

// --- window rules -----------------------------------------------------------
// General customisation data (slice 2): how a panel opens. Applied when
// a panel is newly opened; exact-id rules are set from the context menu
// / commands, glob rules persist in the same meta.

export function setWindowRule(rule: WindowRule): void {
  setWindowsMeta({ ...windowsMeta, rules: upsertWindowRule(windowsMeta.rules, rule) });
  saveLayout();
}

export function updateWindowRule(originalMatch: string, rule: WindowRule): void {
  setWindowsMeta({
    ...windowsMeta,
    rules: replaceWindowRule(windowsMeta.rules, originalMatch, rule),
  });
  saveLayout();
}

export function reorderWindowRule(match: string, delta: -1 | 1): void {
  setWindowsMeta({ ...windowsMeta, rules: moveWindowRule(windowsMeta.rules, match, delta) });
  saveLayout();
}

export function clearWindowRule(match: string): void {
  setWindowsMeta({
    ...windowsMeta,
    rules: windowsMeta.rules.filter((rule) => rule.match !== match),
  });
  saveLayout();
}

/** Apply the matching rule to a just-opened panel. Returns applied. */
export function applyWindowRuleForPanel(id: string): boolean {
  const panel = api?.getPanel(id);
  const rule = matchWindowRule(windowsMeta.rules, id);
  if (!api || !panel || !rule) return false;
  if (rule.workspaceId && rule.workspaceId !== windowsMeta.activeWorkspaceId) {
    return movePanelToWorkspace(id, rule.workspaceId);
  }
  if (rule.mode === 'floating') {
    if (rule.snapZone) snapPanelById(id, rule.snapZone);
    else if (panel.api.location.type !== 'floating') toggleFloatPanelById(id);
  } else if (panel.api.location.type === 'floating') {
    toggleFloatPanelById(id);
  }
  if (rule.alwaysOnTop && !windowsMeta.alwaysOnTop.includes(id)) {
    toggleAlwaysOnTopById(id);
  }
  return true;
}
import { closableTabIds, popClosedFile, pushClosedFile } from '@/lib/pinned-tabs';
  adjacentDisplayZoneIndex,
  cycleDisplayZoneLayout,
  type DisplayZoneLayoutId,
  displayZoneIndexForRect,
  displayZoneRects,
  moveRectToDisplayZone,
} from '@/lib/window-manager/display-zones';
  clampAutoRaiseDelayMs,
  cycleWindowFocusMode,
  decideHoverFocus,
  emptyFocusHistory,
  isWindowFocusMode,
  pruneFocusHistory,
  recordFocus,
  stepFocusHistory,
  type WindowFocusMode,
} from '@/lib/window-manager/focus-policy';
  nextPresetName,
  removeLayoutPreset,
  renameLayoutPreset,
  upsertLayoutPreset,
} from '@/lib/window-manager/layout-presets';
  applyStackingOp,
  normalizeStackingOrder,
  type StackingOp,
  stackingPosition,
  stackingZIndex,
} from '@/lib/window-manager/stacking-order';
  interpretWindowModeKey,
  nextWindowModeState,
  type WindowModeKind,
  type WindowModeState,
} from '@/lib/window-manager/window-mode';
export { DISPLAY_ZONE_LAYOUTS, type DisplayZoneLayoutId } from '@/lib/window-manager/display-zones';
export type { WindowModeKind, WindowModeState } from '@/lib/window-manager/window-mode';
// secondaryPanelLocation`) and the secondary SIDEBAR (left/right only,
// `general.secondarySidebarSide`, independent of the main sidebar's
// side). Same Dockview instance as the main grid, so tab drag between
    const width = loadLocalSettings().values['general.secondarySidebarWidth'];
  settingLocation: () =>
    loadLocalSettings().values['general.secondarySidebarSide'] === 'right' ? 'right' : 'left',
      persistSetting('general.secondarySidebarSide', location);
    installHoverFocus();
  const pinnedPanelIds = api.panels.filter((panel) => panel.api.isPinned).map((panel) => panel.id);
  if (activePanelId && !navigatingFocusHistory) {
    focusHistory = recordFocus(focusHistory, activePanelId);
  if (strictFocusCleared && activePanelId === strictClearedPanelId) {
    if (store.activePanelId !== null) store.setActivePanelId(null);
  } else if (activePanelId !== store.activePanelId) store.setActivePanelId(activePanelId);
/** Apply the configured secondary-sidebar width live (setting change):
/** Pin/unpin a tab (Dockview PinnedTabs: pinned tabs render first in
 * their group and bulk-close operations spare them). Pinning an editor
  const next = !panel.api.isPinned;
  panel.api.setPinned(next);
  const pinned = new Set(panel.group.panels.filter((p) => p.api.isPinned).map((p) => p.id));
  const pinned = new Set(panels.filter((p) => p.api.isPinned).map((p) => p.id));
  /** Floating stacking position (1 = bottom); null when not floating. */
  stacking: { position: number; count: number } | null;
      stacking:
        groupMode(group) === 'floating'
          ? stackingPosition(
              normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
              group.panels[0].id,
            )
          : null,
        stacking: null,
        stacking: null,
    const tree = tilingSplitTree(layout, windows.length, mainCardRect());
  return index >= 0 ? index : 0;
// --- Focus policy + history (slice 9) -----------------------------------
let focusHistory = emptyFocusHistory();
let navigatingFocusHistory = false;
let strictFocusCleared = false;
let strictClearedPanelId: string | null = null;
let hoverFocusInstalled = false;
let autoRaiseTimer: ReturnType<typeof setTimeout> | null = null;
let lastHoveredPanelId: string | null = null;
export { WINDOW_FOCUS_MODES } from '@/lib/window-manager/focus-policy';
export function windowFocusMode(): WindowFocusMode {
  const value = getSettingsValues()['general.windowFocusMode'];
  return isWindowFocusMode(value) ? value : 'click';
export function setWindowFocusMode(mode: WindowFocusMode): WindowFocusMode {
  updateSettingsValues({ 'general.windowFocusMode': mode });
  if (mode !== 'strict') strictFocusCleared = false;
  return mode;
export function cycleWindowFocusModeSetting(): WindowFocusMode {
  return setWindowFocusMode(cycleWindowFocusMode(windowFocusMode()));
/** Back/forward through focus history (skips closed panels). */
export function navigateFocusHistory(delta: -1 | 1): boolean {
  focusHistory = pruneFocusHistory(focusHistory, (id) => Boolean(api?.getPanel(id)));
  const stepped = stepFocusHistory(focusHistory, delta, (id) => Boolean(api?.getPanel(id)));
  if (!stepped.panelId) return false;
  focusHistory = stepped.history;
  strictFocusCleared = false;
  navigatingFocusHistory = true;
    activatePanelById(stepped.panelId);
    raiseFloatingWindow(stepped.panelId);
    navigatingFocusHistory = false;
function hoveredWindowPanelId(x: number, y: number): string | null {
  const candidates = listWindows().filter(
    (entry) =>
      entry.mode !== 'minimized' &&
      entry.rect &&
      x >= entry.rect.x &&
      x < entry.rect.x + entry.rect.width &&
      y >= entry.rect.y &&
      y < entry.rect.y + entry.rect.height,
  // Floating peers sit above tiled: prefer floating, then smallest area.
  candidates.sort((a, b) => {
    const rank = (entry: (typeof candidates)[number]) => (entry.mode === 'floating' ? 0 : 1);
    const area = (entry: (typeof candidates)[number]) =>
      entry.rect ? entry.rect.width * entry.rect.height : Number.MAX_SAFE_INTEGER;
    return rank(a) - rank(b) || area(a) - area(b);
  return candidates[0]?.activePanelId ?? null;
function installHoverFocus() {
  if (hoverFocusInstalled || typeof document === 'undefined') return;
  hoverFocusInstalled = true;
  document.addEventListener(
    'pointermove',
    (event) => {
      const mode = windowFocusMode();
      if (mode === 'click') return;
      const hovered = hoveredWindowPanelId(event.clientX, event.clientY);
      if (hovered === lastHoveredPanelId && hovered !== null) return;
      lastHoveredPanelId = hovered;
      if (autoRaiseTimer) clearTimeout(autoRaiseTimer);
      const decision = decideHoverFocus({
        mode,
        hoveredPanelId: hovered,
        activePanelId: strictFocusCleared ? null : (api?.activePanel?.id ?? null),
        dragging: event.buttons !== 0,
      if (decision.action === 'focus') {
        strictFocusCleared = false;
        activatePanelById(decision.panelId);
        const delay = clampAutoRaiseDelayMs(getSettingsValues()['general.windowAutoRaiseDelayMs']);
        autoRaiseTimer = setTimeout(() => {
          if (lastHoveredPanelId === decision.panelId) raiseFloatingWindow(decision.panelId);
        }, delay);
      } else if (decision.action === 'clear') {
        strictFocusCleared = true;
        strictClearedPanelId = api?.activePanel?.id ?? null;
        useAppStore.getState().setActivePanelId(null);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    { passive: true },
    applyStackingOrder();
  applyStackingOrder();
 * Modal move/resize mode (slice 10): arrows/hjkl nudge repeatedly,
 * Shift = coarse, Tab switches kind, Enter/Escape exits. Move on a
 * tiled window swaps with the neighbour; on floating it translates.
 * The mode owns the keyboard (capture) until it exits; entering the
 * same kind again toggles off. State is transient, never persisted.
let windowModeState: WindowModeState | null = null;
const windowModeListeners = new Set<() => void>();
function setWindowModeState(next: WindowModeState | null) {
  if (windowModeState === next) return;
  windowModeState = next;
  if (next) window.addEventListener('keydown', onWindowModeKeydown, true);
  else window.removeEventListener('keydown', onWindowModeKeydown, true);
  for (const listener of windowModeListeners) listener();
export function getWindowModeState(): WindowModeState | null {
  return windowModeState;
export function useWindowModeState(): WindowModeState | null {
      windowModeListeners.add(listener);
      return () => windowModeListeners.delete(listener);
    getWindowModeState,
    getWindowModeState,
export function exitWindowMode() {
  setWindowModeState(null);
/** Enter (or toggle/switch) move/resize mode for the active window. */
export function toggleWindowMode(kind: WindowModeKind): boolean {
  const panelId = api?.activePanel?.id;
  setWindowModeState(nextWindowModeState(windowModeState, kind, panelId));
  return windowModeState !== null;
function onWindowModeKeydown(event: KeyboardEvent) {
  const state = windowModeState;
  if (!state) return;
  const result = interpretWindowModeKey(state, event.key, event.shiftKey);
  if (result.action === 'pass') return;
  event.preventDefault();
  event.stopPropagation();
  if (result.action === 'exit') {
    exitWindowMode();
  if (result.action === 'switch-kind') {
    setWindowModeState({ kind: result.kind, panelId: state.panelId });
  if (result.action !== 'nudge') return;
  // Mode follows its window even if focus drifted; gone = exit.
  if (!api?.getPanel(state.panelId)) {
    exitWindowMode();
  if (api.activePanel?.id !== state.panelId) activatePanelById(state.panelId);
  if (state.kind === 'resize') {
    resizeActiveWindow(result.direction, result.step);
  } else if (api.activePanel?.api.location.type === 'floating') {
    moveActiveWindow(result.direction, result.step);
    swapWindowDirection(result.direction);
  if (!panel || panel.api.location.type !== 'floating') return;
    applyStackingOrder();
  applyStackingOrder();
  applyStackingOrder();
/** Stacking key for a floating window: its first panel id (stable across tab switches). */
function floatingWindowKeys(): string[] {
  return (api?.groups ?? [])
    .filter((group) => group.api.location.type === 'floating' && group.panels.length > 0)
    .map((group) => group.panels[0].id);
function stackingKeyForPanel(panelId: string): string | null {
  if (!panel || panel.api.location.type !== 'floating') return null;
  return panel.group.panels[0]?.id ?? null;
 * Apply the persisted stacking order (slice 11) to floating window
 * elements: normal windows bottom -> top, always-on-top band above.
 * Reconciles stale/new keys into the meta without saving (the next
 * layout save persists it).
function applyStackingOrder() {
  const floating = api.groups.filter(
  const order = normalizeStackingOrder(
    windowsMeta.stackingOrder,
    floating.map((group) => group.panels[0].id),
  if (order.join('\n') !== windowsMeta.stackingOrder.join('\n')) {
    setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  const onTopKeys = new Set(
    floating
      .filter((group) => group.panels.some((panel) => windowsMeta.alwaysOnTop.includes(panel.id)))
      .map((group) => group.panels[0].id),
    const key = group.panels[0].id;
    element.dataset.alwaysOnTop = onTopKeys.has(key) ? 'true' : 'false';
    element.style.zIndex = String(stackingZIndex(order, key, onTopKeys));
/** Raise a floating window to the front of its band (activation). */
  const key = stackingKeyForPanel(panelId);
  if (!key) return;
  const order = applyStackingOp(
    normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
    key,
    'front',
  setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  applyStackingOrder();
 * Explicit stacking operation on a floating window (slice 11):
 * raise/lower swap with the neighbour, front/back move to the ends.
 * Tiled/edge windows are peers in-flow and report false.
export function stackWindowById(id: string, op: StackingOp): boolean {
  const key = stackingKeyForPanel(id);
  if (!key) return false;
  const order = applyStackingOp(
    normalizeStackingOrder(windowsMeta.stackingOrder, floatingWindowKeys()),
    key,
    op,
  setWindowsMeta({ ...windowsMeta, stackingOrder: order });
  applyStackingOrder();
  applyStackingOrder();
  applyStackingOrder();
  applyStackingOrder();
  applyStackingOrder();
  groups.forEach((group, index) => placeFloatingGroup(group, rects[index]));
  applyStackingOrder();
  applyStackingOrder();
export function windowRuleForPanel(id: string): WindowRule | null {
// --- layout presets (slice 7) -----------------------------------------------
/** Save the current arrangement as a named preset (auto-named if omitted). */
export function saveLayoutPreset(name?: string): string | null {
  const blob = strippedBlob();
  const presetName = name?.trim() ? name : nextPresetName(windowsMeta.presets);
  const presets = upsertLayoutPreset(
    windowsMeta.presets,
    presetName,
    blob,
    windowsMeta.tilingLayout,
  if (!presets) return null;
  setWindowsMeta({ ...windowsMeta, presets });
    presets.find((preset) => preset.name.toLowerCase() === presetName.trim().toLowerCase())?.id ??
    null
/** Apply a preset to the active workspace (replaces its arrangement). */
export function applyLayoutPreset(id: string): boolean {
  const preset = windowsMeta.presets.find((entry) => entry.id === id);
  if (!api || !preset || !isValidBlob(preset.blob)) return false;
  setWindowsMeta({ ...windowsMeta, tilingLayout: preset.tilingLayout, minimized: [] });
    loadLayout(preset.blob);
  applyStackingOrder();
export function applyLayoutPresetByIndex(index: number): boolean {
  const preset = windowsMeta.presets[index];
  return preset ? applyLayoutPreset(preset.id) : false;
export function deleteLayoutPreset(id: string): boolean {
  if (!windowsMeta.presets.some((preset) => preset.id === id)) return false;
  setWindowsMeta({ ...windowsMeta, presets: removeLayoutPreset(windowsMeta.presets, id) });
export function renameLayoutPresetById(id: string, name: string): boolean {
  const presets = renameLayoutPreset(windowsMeta.presets, id, name);
  if (!presets) return false;
  setWindowsMeta({ ...windowsMeta, presets });
// --- display zones (slice 8) ------------------------------------------------
// Virtual monitors inside the viewport: floating windows snap to a
// zone and move between zones keeping relative geometry, exactly the
// multi-monitor move semantic, ahead of native Tauri displays.
export function setDisplayZoneLayout(layout: DisplayZoneLayoutId): void {
  setWindowsMeta({ ...windowsMeta, displayZones: layout });
export function cycleDisplayZones(): DisplayZoneLayoutId {
  const next = cycleDisplayZoneLayout(windowsMeta.displayZones);
  setDisplayZoneLayout(next);
/** Current zone rects in viewport coords. */
export function currentDisplayZoneRects(): WindowRect[] {
  return displayZoneRects(windowsMeta.displayZones, viewportRect(), windowGap());
/** Snap a window to display zone `index`; tiled windows float first. */
export function snapPanelToDisplayZone(id: string, index: number): boolean {
  const rect = currentDisplayZoneRects()[index];
  if (!api || !panel || !rect) return false;
  applyStackingOrder();
export function snapActivePanelToDisplayZone(index: number): boolean {
  return id ? snapPanelToDisplayZone(id, index) : false;
 * Move the active floating window to the next/previous display zone,
 * preserving relative position/size. Tiled windows snap-float into
 * the adjacent zone from the zone their centre sits in.
export function moveActivePanelToAdjacentDisplayZone(delta: -1 | 1): boolean {
  const zones = currentDisplayZoneRects();
  const current = displayZoneIndexForRect(zones, rect);
  const target = adjacentDisplayZoneIndex(zones.length, current, delta);
  if (target < 0) return false;
  if (panel.api.location.type !== 'floating') {
    return snapPanelToDisplayZone(panel.id, target);
  const next = moveRectToDisplayZone(rect, zones[current], zones[target]);
  placeFloatingGroup(panel.group, next);
  applyStackingOrder();
