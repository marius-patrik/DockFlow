/**
 * Layout blob load/reset + Dockview init wiring. Split from layout.ts.
 */

import { documentPathFromPanelId } from '@dockflow/plugin-document/functions/document';
import type { DockviewApi, DockviewReadyEvent, SerializedDockview } from 'dockview-react';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { rafCoalesce } from '@/lib/drag/raf-coalesce';
import {
  BROWSER_PAGE_PREFIX,
  DOCKVIEW_COMPONENT_NAMES,
  PANEL_IDS,
  type PanelId,
  SEARCH_EDITOR_PREFIX,
  TERMINAL_SESSION_PREFIX,
} from '@/lib/layout/panel-ids';
import { panelTitle, pathFromPanelId } from '@/lib/layout/panel-registry';
import { parseLayoutHistory } from '@/lib/layout-history/parse-layout-history';
import { LAYOUT_HISTORY_KEY } from '@/lib/layout-history/record-layout-snapshot';
import { stepLayoutHistory } from '@/lib/layout-history/step-layout-history';
import { loadLocalSettings } from '@/lib/settings';
import { type LayoutBlob, useAppStore } from '@/store/app-store';
import { registerEditorOpener } from '@/store/register-editor-opener';
import { parseWindowsMeta } from '../window-manager/parse-windows-meta';
import { areaGroup } from './area-group';
import { globalSlot } from './core';
import { type EdgeArea, panelArea, sidebarArea } from './edge-areas';
import { ensureAreaGroup } from './ensure-area-group';
import { groupPosition } from './group-position';
import { openDocumentFile, openFileInEditor, openPanel } from './panels';
import { saveLayout } from './save-layout';
import { schedulePersist } from './schedule-persist';
import { api, setApi } from './set-api';
import { setApplying } from './set-applying';
import { disposables, setDisposables } from './set-disposables';
import { setLastOpenTarget } from './set-last-open-target';
import { preservingWindowsMeta } from './set-preserving-windows-meta';
import { setWindowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

export function isValidBlob(value: unknown): value is LayoutBlob {
  if (!value || typeof value !== 'object') return false;
  const blob = value as Partial<LayoutBlob>;
  return blob.version === 1 && Boolean(blob.layout) && typeof blob.layout === 'object';
}

// Derived from the one component-name definition (#1730): the hand
// list here had drifted and pruned search-editor/editor panels out
// of saved layouts. Lazy: blob <-> panel-registry is a cycle, and
// reading DOCKVIEW_COMPONENT_NAMES at module init hits its TDZ
// whenever blob is entered first.
let knownComponentsCache: Set<string> | undefined;
export function knownComponents(): Set<string> {
  knownComponentsCache ??= new Set<string>(DOCKVIEW_COMPONENT_NAMES);
  return knownComponentsCache;
}

export type SerializedNode = {
  type?: string | undefined;
  data?: unknown | undefined;
  [key: string]: unknown;
};

/**
 * Drop panels whose component no longer exists (e.g. removed Overview /
 * Components panels in old saved layouts) from a serialized Dockview layout.
 * Returns a pruned copy, or null when nothing recognisable remains.
 */
export function pruneSerializedLayout(layout: unknown): SerializedDockview | null {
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

  // Persisted layouts used panel id 'chat' before the Agent rename.
  if (source.panels.chat && !source.panels.agent) {
    source.panels.agent = source.panels.chat;
    delete source.panels.chat;
  }
  for (const panel of Object.values(source.panels)) {
    if (panel?.contentComponent === 'chat') panel.contentComponent = 'agent';
  }
  const migrateViews = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    if (Array.isArray(record.views)) {
      record.views = record.views.map((id) => (id === 'chat' ? 'agent' : id));
    }
    if (record.activeView === 'chat') record.activeView = 'agent';
    for (const value of Object.values(record)) migrateViews(value);
  };
  migrateViews(source);
  const kept = new Set<string>();
  for (const [id, panel] of Object.entries(source.panels)) {
    if (panel?.contentComponent && knownComponents().has(panel.contentComponent)) {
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
        const nextActive = leaf.views[0];
        if (nextActive) leaf.activeView = nextActive;
        else delete leaf.activeView;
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
      const nextActive = group.views[0];
      if (nextActive) group.activeView = nextActive;
      else delete group.activeView;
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
  setApplying(true);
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
    setApplying(false);
  }
}

/**
 * Step through recorded arrangements (§12 time machine). Returns the
 * position reached ("2 of 5"), or null at either end / with no
 * history, so the caller explains instead of silently no-oping.
 */
export function stepLayoutArrangement(direction: -1 | 1): string | null {
  let history = parseLayoutHistory(null);
  try {
    history = parseLayoutHistory(readScopedMirror(LAYOUT_HISTORY_KEY));
  } catch (error) {
    ignoreCaughtError(
      'read layout history',
      error,
      'unreadable history reads as nothing to step through',
    );
    return null;
  }
  const stepped = stepLayoutHistory(history, direction);
  if (stepped.entry === null) return null;
  let blob: unknown;
  try {
    blob = JSON.parse(stepped.entry);
  } catch (error) {
    ignoreCaughtError(
      'parse layout history entry',
      error,
      'a corrupt history entry reads as nothing to step to',
    );
    return null;
  }
  if (!loadLayout(blob)) return null;
  try {
    writeScopedMirror(LAYOUT_HISTORY_KEY, JSON.stringify(stepped.history));
  } catch {
    // Stepped arrangement is on screen; persistence is best-effort.
  }
  // Persist the stepped arrangement as current without recording it
  // as a new step (that would truncate the forward branch).
  saveLayout({ recordHistory: false });
  return `${stepped.history.index + 1} of ${stepped.history.entries.length}`;
}

/** Reset = back to the empty workspace (the default layout). */
export function resetLayout() {
  if (!api) return;
  panelArea.wantedOpen = false;
  sidebarArea.wantedOpen = false;
  setLastOpenTarget(null);
  setApplying(true);
  try {
    api.clear();
    // clear() keeps the edge groups registered (empty); hide them too.
    for (const area of [panelArea, sidebarArea]) {
      const group = areaGroup(area);
      const position = group ? groupPosition(group) : null;
      if (position) api.setEdgeGroupVisible(position, false);
    }
  } finally {
    setApplying(false);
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
      !panel.id.startsWith(SEARCH_EDITOR_PREFIX) &&
      // Terminal titles carry the live cwd; the panel owns them.
      !panel.id.startsWith(TERMINAL_SESSION_PREFIX) &&
      panel.id !== 'terminal'
    )
      panel.api.setTitle(panelTitle(panel.id));
  }
}

export function addPanel(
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
  setDisposables([]);
  setLastOpenTarget(null);
  panelArea.wasOpen = false;
  sidebarArea.wasOpen = false;
  const dockApi = event.api;
  setApi(dockApi);
  globalSlot.__dockflowApi = dockApi;

  registerEditorOpener((path, options) => openFileInEditor(path, options));

  // Edge area locations come from settings (live changes via App effect).
  panelArea.setStore({ location: panelArea.settingLocation() });
  sidebarArea.setStore({ location: sidebarArea.settingLocation() });

  // Restore the remembered layout; with none/corrupt, start empty.
  const stored = useAppStore.getState().layoutBlob;
  if (!loadLayout(stored)) {
    setApplying(true);
    try {
      dockApi.clear();
    } finally {
      setApplying(false);
    }
  }
  syncStore();

  // Start panel: only when nothing was remembered (empty default wins
  // unless a start panel is explicitly set in settings).
  if (dockApi.panels.length === 0) {
    const startPanel = loadLocalSettings().values['general.startPanel'];
    if (startPanel === 'chat') {
      // Legacy Chat start panel: renamed to Agent.
      openPanel('agent');
    } else if (startPanel === 'editor') {
      // Legacy Code start panel: the Code app.
      openPanel('code');
    } else if (
      typeof startPanel === 'string' &&
      startPanel !== 'none' &&
      ((PANEL_IDS as readonly string[]).includes(startPanel) ||
        startPanel === 'appearance' ||
        startPanel === 'layout')
    ) {
      // Legacy appearance/layout start panels open the one Settings
      // app at the matching view (openPanel migrates the id).
      openPanel(startPanel as PanelId);
    }
  }

  // Dockview fires layout-change continuously while a window, tab
  // or splitter drags; syncing the store per event re-renders the
  // shell against the pointer. Coalesce to one sync per frame.
  const coalescedSync = rafCoalesce<null>(() => {
    syncStore();
    schedulePersist();
  });
  const onChange = () => coalescedSync.schedule(null);
  // Stamp the shared drag state for Dockview's own drags (tab,
  // floating header, sash) so CSS can drop transitions/blur.
  const onDragPointerDown = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (
      !target?.closest(
        '.dv-tab, .dv-sash, .dv-floating-overlay-host .dv-tabs-and-actions-container',
      )
    )
      return;
    document.documentElement.dataset.dragging = 'true';
    window.addEventListener('pointerup', () => delete document.documentElement.dataset.dragging, {
      once: true,
    });
    window.addEventListener(
      'pointercancel',
      () => delete document.documentElement.dataset.dragging,
      { once: true },
    );
  };
  window.addEventListener('pointerdown', onDragPointerDown, true);
  disposables.push({
    dispose: () => window.removeEventListener('pointerdown', onDragPointerDown, true),
  });
  disposables.push(
    dockApi.onDidActivePanelChange(onChange),
    dockApi.onDidAddPanel(onChange),
    dockApi.onDidRemovePanel(onChange),
    dockApi.onDidLayoutChange(onChange),
  );

  const onOpenDocument = (event: Event) => {
    const detail = (event as CustomEvent<{ path?: string; url?: string }>).detail;
    if (detail?.path) openDocumentFile(detail.path);
    else openPanel('document');
  };
  window.addEventListener('dockflow:open-document', onOpenDocument);
  window.addEventListener('dockflow:open-pdf', onOpenDocument);
  // Illustrator routing (#1818): the panel consumes the pending path
  // from @dockflow/lib/illustrator-open-request on mount.
  const onOpenIllustrator = () => openPanel('illustrator');
  window.addEventListener('dockflow:open-illustrator', onOpenIllustrator);
  disposables.push({
    dispose: () => {
      window.removeEventListener('dockflow:open-document', onOpenDocument);
      window.removeEventListener('dockflow:open-pdf', onOpenDocument);
      window.removeEventListener('dockflow:open-illustrator', onOpenIllustrator);
    },
  });

  // Flush the local copy synchronously before the tab goes away.
  const flush = () => saveLayout();
  window.addEventListener('beforeunload', flush);
  disposables.push({
    dispose: () => window.removeEventListener('beforeunload', flush),
  });
}
