import { pathFromPanelId } from '@/lib/layout/path-from-panel-id';
import { recordFocus } from '@/lib/window-manager/record-focus';
import { useAppStore } from '@/store/app-store';
import { areaGroup } from './area-group';
import { areaOfGroup } from './area-of-group';
import { panelArea, sidebarArea } from './edge-areas';
import { loadPinnedPanelIds } from './load-pinned-panel-ids';
import { api } from './set-api';
import { focusHistory, setFocusHistory } from './set-focus-history';
import { setLastOpenTarget } from './set-last-open-target';
import { navigatingFocusHistory } from './set-navigating-focus-history';
import { strictClearedPanelId } from './set-strict-cleared-panel-id';
import { strictFocusCleared } from './set-strict-focus-cleared';
import { setSuppressTargetRecord, suppressTargetRecord } from './set-suppress-target-record';
import { type DockAreaState, dockAreaListeners } from './sync';
import { areaSlotSize } from './sync-area-slot-size';
import { syncAreaStore } from './sync-area-store';

export let dockAreaState: DockAreaState = {
  mainEmpty: true,
  secondaryMaximized: false,
  secondarySlotSize: 0,
  secondarySidebarSlotSize: 0,
};

let ensuringMainGroup = false;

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
