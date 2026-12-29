/**
 * Layout store sync + persistence: dock-area state mirror, syncStore, blob capture, save/schedule. Split from layout.ts.
 */

import { useSyncExternalStore } from 'react';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { pathFromPanelId } from '@/lib/layout/panel-registry';
import { parseLayoutHistory } from '@/lib/layout-history/parse-layout-history';
import {
  LAYOUT_HISTORY_KEY,
  recordLayoutSnapshot,
} from '@/lib/layout-history/record-layout-snapshot';
import { recordFocus } from '@/lib/window-manager/focus-policy';
import { type LayoutBlob, registerEditorOpener, useAppStore } from '@/store/app-store';
import {
  api,
  applying,
  focusHistory,
  globalSlot,
  loadPinnedPanelIds,
  navigatingFocusHistory,
  persistTimer,
  setApi,
  setFocusHistory,
  setLastOpenTarget,
  setPersistTimer,
  setSuppressTargetRecord,
  strictClearedPanelId,
  strictFocusCleared,
  suppressTargetRecord,
  syncHandler,
  windowsMeta,
} from './core';
import {
  areaGroup,
  areaOfGroup,
  type EdgeArea,
  groupPosition,
  groupSize,
  panelArea,
  sidebarArea,
  syncAreaStore,
} from './edge-areas';
import { openFileInEditor } from './panels';
import { installHoverFocus } from './windows';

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

/** Re-assert wiring after HMR module reloads (api/opener may have reset). */
export function ensureLayoutWiring() {
  if (!api && globalSlot.__dockflowApi) setApi(globalSlot.__dockflowApi);
  if (api) {
    registerEditorOpener((path, options) => openFileInEditor(path, options));
    installHoverFocus();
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

export function syncStore() {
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
    setSuppressTargetRecord(true);
    queueMicrotask(() => {
      setSuppressTargetRecord(false);
    });
  }
  panelArea.wasOpen = panelOpen;
  sidebarArea.wasOpen = sidebarOpen;
  const activePanel = api.activePanel;
  if (activePanel && !suppressTargetRecord) {
    const area = areaOfGroup(activePanel.group);
    if (area) {
      if (area.id === 'panel' ? panelOpen : sidebarOpen) {
        setLastOpenTarget({ kind: 'edge', area: area.id });
      }
    } else {
      setLastOpenTarget({ kind: 'group', groupId: activePanel.group.id });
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
  if (activePanelId && !navigatingFocusHistory) {
    setFocusHistory(recordFocus(focusHistory, activePanelId));
  }
  if (strictFocusCleared && activePanelId === strictClearedPanelId) {
    if (store.activePanelId !== null) store.setActivePanelId(null);
  } else if (activePanelId !== store.activePanelId) store.setActivePanelId(activePanelId);
  const openFiles = panelIds
    .map((id) => pathFromPanelId(id))
    .filter((path): path is string => path !== null);
  if (openFiles.join('\n') !== store.openFiles.join('\n')) store.setOpenFiles(openFiles);
  const activeFile = pathFromPanelId(activePanelId);
  if (activeFile && activeFile !== store.selectedFile) store.setSelectedFile(activeFile);
}

export function currentBlob(): LayoutBlob | null {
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
export function saveLayout(options?: { recordHistory?: boolean }) {
  const blob = currentBlob();
  if (!blob) return;
  useAppStore.getState().setLayoutBlob(blob);
  syncHandler?.(blob);
  // Time-machine history (§12): every distinct arrangement is a step
  // the user can walk back through. Stepping itself suppresses this
  // via `applying`, so a restored arrangement is not re-recorded.
  if (!applying && options?.recordHistory !== false) {
    try {
      const history = recordLayoutSnapshot(
        parseLayoutHistory(readScopedMirror(LAYOUT_HISTORY_KEY)),
        JSON.stringify(blob),
      );
      writeScopedMirror(LAYOUT_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // History is a convenience; a full/blocked store never breaks save.
    }
  }
}

export function schedulePersist() {
  if (applying) return;
  if (persistTimer) clearTimeout(persistTimer);
  setPersistTimer(
    setTimeout(() => {
      syncStore();
      saveLayout();
    }, 500),
  );
}
