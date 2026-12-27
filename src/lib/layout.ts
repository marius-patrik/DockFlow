import type {
  DockviewApi,
  DockviewReadyEvent,
  IDockviewPanelProps,
  SerializedDockview,
} from 'dockview-react';
import { type ComponentType, createElement, type FunctionComponent, lazy, Suspense } from 'react';
import { DockviewTab } from '@/components/DockviewTab';
import { PanelErrorBoundary } from '@/components/PanelStates';
import i18n from '@/i18n';
import { loadLocalSettings } from '@/lib/settings';
import { FileExplorerPanel } from '@/panels/FileExplorerPanel';
import { GitHubPanel } from '@/panels/GitHubPanel';
import { TerminalPanel } from '@/panels/TerminalPanel';
import { type LayoutBlob, registerEditorOpener, useAppStore } from '@/store/app-store';

function lazyPanel(loader: () => Promise<{ default: unknown }>, label: string): ComponentType {
  const Lazy = lazy(loader as () => Promise<{ default: ComponentType<Record<string, unknown>> }>);
  // biome-ignore lint/correctness/noComponentHookFactories: registry is built once at module level
  return function LazyPanel(props: Record<string, unknown>) {
    return createElement(
      PanelErrorBoundary,
      { label: label.replace(/^Loading |…$/g, '') },
      createElement(
        Suspense,
        {
          fallback: createElement('div', { className: 'p-4 text-sm text-muted-foreground' }, label),
        },
        createElement(Lazy as ComponentType<Record<string, unknown>>, props),
      ),
    );
  };
}

/** Editor files are real Dockview tabs: one panel per file, id `editor:<path>`. */
export const EDITOR_FILE_PREFIX = 'editor:';
export const EDITOR_FILE_COMPONENT = 'editor-file';
export const EDITOR_FILE_TAB = 'editor-file-tab';

export function editorPanelId(path: string): string {
  return `${EDITOR_FILE_PREFIX}${path}`;
}

export function pathFromPanelId(id: string | null | undefined): string | null {
  return id?.startsWith(EDITOR_FILE_PREFIX) ? id.slice(EDITOR_FILE_PREFIX.length) : null;
}

export const PANEL_IDS = [
  'files',
  'git',
  'github',
  'editor',
  'flow',
  'data',
  'chat',
  'terminal',
  'settings',
] as const;

export type PanelId = (typeof PANEL_IDS)[number];

export interface PanelDefinition {
  id: PanelId;
  titleKey: string;
  component: ComponentType;
}

export const PANEL_REGISTRY: Record<PanelId, PanelDefinition> = {
  files: { id: 'files', titleKey: 'files', component: FileExplorerPanel },
  git: {
    id: 'git',
    titleKey: 'git',
    component: lazyPanel(
      () => import('@/panels/GitPanel').then((module) => ({ default: module.GitPanel })),
      'Loading git…',
    ),
  },
  github: { id: 'github', titleKey: 'github', component: GitHubPanel },
  editor: {
    id: 'editor',
    titleKey: 'editor',
    component: lazyPanel(
      () => import('@/panels/EditorPanel').then((module) => ({ default: module.EditorPanel })),
      'Loading Monaco…',
    ),
  },
  flow: {
    id: 'flow',
    titleKey: 'mermaid',
    component: lazyPanel(
      () => import('@/panels/FlowPanel').then((module) => ({ default: module.FlowPanel })),
      'Loading Mermaid…',
    ),
  },
  data: {
    id: 'data',
    titleKey: 'database',
    component: lazyPanel(
      () => import('@/panels/DatabasePanel').then((module) => ({ default: module.DatabasePanel })),
      'Loading database…',
    ),
  },
  chat: {
    id: 'chat',
    titleKey: 'chat',
    component: lazyPanel(
      () => import('@/panels/ChatPanel').then((module) => ({ default: module.ChatPanel })),
      'Loading chat…',
    ),
  },
  terminal: { id: 'terminal', titleKey: 'terminal', component: TerminalPanel },
  settings: {
    id: 'settings',
    titleKey: 'settings',
    component: lazyPanel(
      () => import('@/panels/SettingsPanel').then((module) => ({ default: module.SettingsPanel })),
      'Loading settings…',
    ),
  },
};

/** Component map for DockviewReact (component name === panel id, plus the
 * dynamic per-file editor component; saved layouts restore editor:<path>
 * panels through it, with the path in params). */
function withErrorBoundary(
  component: ComponentType,
  label: string,
): FunctionComponent<IDockviewPanelProps> {
  // biome-ignore lint/correctness/noComponentHookFactories: registry built once at module level
  return function BoundedPanel(props: IDockviewPanelProps) {
    return createElement(
      PanelErrorBoundary,
      { label },
      createElement(component as ComponentType<Record<string, unknown>>, {
        ...(props as unknown as Record<string, unknown>),
      }),
    );
  };
}

export const dockviewComponents: Record<string, FunctionComponent<IDockviewPanelProps>> = {
  ...Object.fromEntries(
    PANEL_IDS.map((id) => [id, withErrorBoundary(PANEL_REGISTRY[id].component, panelTitle(id))]),
  ),
  [EDITOR_FILE_COMPONENT]: lazyPanel(
    () =>
      import('@/panels/EditorPanel').then((module) => ({
        default: module.EditorFilePanel,
      })),
    'Loading Monaco…',
  ) as FunctionComponent<IDockviewPanelProps>,
};

export const dockviewTabComponents = {
  [EDITOR_FILE_TAB]: DockviewTab,
};

/** Default tab renderer for every panel (icon + title per tabDisplay setting). */
export const dockviewDefaultTabComponent = DockviewTab;

export function panelTitle(id: string): string {
  const filePath = pathFromPanelId(id);
  if (filePath) return filePath.split('/').pop() ?? filePath;
  const definition = PANEL_REGISTRY[id as PanelId];
  return definition ? i18n.t(definition.titleKey) : id;
}

const globalSlot = globalThis as { __dockflowApi?: DockviewApi | null };
let api: DockviewApi | null = globalSlot.__dockflowApi ?? null;
if (api) {
  // Module was hot-reloaded while Dockview stayed mounted: re-register the
  // editor opener (store module may have reloaded too) so openFile works.
  registerEditorOpener((path) => openFileInEditor(path));
}
let disposables: Array<{ dispose: () => void }> = [];
let persistTimer: ReturnType<typeof setTimeout> | null = null;
/** Set by the app shell: pushes the layout blob to the account (Postgres). */
let syncHandler: ((blob: LayoutBlob) => void) | null = null;
/** True while applying a layout programmatically, to avoid save loops. */
let applying = false;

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
    registerEditorOpener((path) => openFileInEditor(path));
    syncStore();
  }
}

function syncStore() {
  if (!api) return;
  const store = useAppStore.getState();
  const panelIds = api.panels.map((panel) => panel.id);
  if (panelIds.join('\n') !== store.panelIds.join('\n')) store.setPanelIds(panelIds);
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
  return { version: 1, layout: api.toJSON() };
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

function isValidBlob(value: unknown): value is LayoutBlob {
  if (!value || typeof value !== 'object') return false;
  const blob = value as Partial<LayoutBlob>;
  return blob.version === 1 && Boolean(blob.layout) && typeof blob.layout === 'object';
}

const KNOWN_COMPONENTS = new Set<string>([...PANEL_IDS, EDITOR_FILE_COMPONENT]);

type SerializedNode = {
  type?: string;
  data?: unknown;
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
    grid?: { root?: SerializedNode };
    panels?: Record<string, { contentComponent?: string }>;
    floatingGroups?: Array<{ data?: SerializedNode; grid?: unknown; position?: unknown }>;
    popoutGroups?: Array<{ data?: SerializedNode; grid?: unknown }>;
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
  if (kept.size === 0) return null;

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
  for (const id of Object.keys(source.panels)) {
    if (!referenced.has(id)) delete source.panels[id];
  }
  if (!rootOk && referenced.size === 0) return null;
  return source as unknown as SerializedDockview;
}

/** Apply a layout blob; empty/corrupt blobs recover to an empty workspace. */
export function loadLayout(blob: unknown): boolean {
  if (!api || !isValidBlob(blob)) return false;
  const pruned = pruneSerializedLayout(blob.layout);
  applying = true;
  try {
    if (!pruned) {
      // Nothing recognisable left (fresh/corrupt/removed panels only):
      // recover to the empty workspace instead of crashing.
      api.clear();
    } else {
      api.fromJSON(pruned);
    }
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
  applying = true;
  try {
    api.clear();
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
    if (!pathFromPanelId(panel.id)) panel.api.setTitle(panelTitle(panel.id));
  }
}

function addPanel(id: PanelId, position?: Parameters<DockviewApi['addPanel']>[0]['position']) {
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
  api = event.api;
  globalSlot.__dockflowApi = api;

  registerEditorOpener((path) => openFileInEditor(path));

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
    if (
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

  // Flush the local copy synchronously before the tab goes away.
  const flush = () => saveLayout();
  window.addEventListener('beforeunload', flush);
  disposables.push({
    dispose: () => window.removeEventListener('beforeunload', flush),
  });
}

export function closePanelById(id: string) {
  api?.getPanel(id)?.api.close();
  syncStore();
}

/** Open (or move) a panel as a tab in a specific Dockview group. */
export function openPanelInGroup(id: PanelId, group: { id: string }) {
  if (!api) return;
  const target = api.groups.find((entry) => entry.id === group.id);
  if (!target) {
    openPanel(id);
    return;
  }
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
  const reference = target.activePanel ?? target.panels[0];
  addPanel(
    id,
    reference
      ? { referencePanel: reference, direction: 'within' }
      : { referenceGroup: target, direction: 'within' },
  );
  api.getPanel(id)?.api.setActive();
  syncStore();
}

export function openPanel(id: PanelId) {
  if (!api) return;
  const existing = api.getPanel(id);
  if (existing) {
    existing.api.setTitle(panelTitle(id));
    existing.api.setActive();
    syncStore();
    return;
  }
  const active = api.activePanel;
  addPanel(id, active ? { referencePanel: active, direction: 'within' } : undefined);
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

export function closeActivePanel() {
  const active = api?.activePanel;
  if (!active) return;
  active.api.close();
  syncStore();
}

export function floatActivePanel() {
  if (!api?.activePanel) return;
  api.addFloatingGroup(api.activePanel, {
    x: 120,
    y: 80,
    width: 720,
    height: 480,
  });
  syncStore();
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

/** Open (or focus) the editor tab for a file. */
export function openFileInEditor(path: string) {
  if (!api) return;
  const id = editorPanelId(path);
  const existing = api.getPanel(id);
  if (existing) {
    existing.api.setTitle(path.split('/').pop() ?? path);
    existing.api.setActive();
    syncStore();
    return;
  }
  const active = api.activePanel;
  api.addPanel({
    id,
    component: EDITOR_FILE_COMPONENT,
    tabComponent: EDITOR_FILE_TAB,
    title: path.split('/').pop() ?? path,
    params: { path },
    ...(active ? { position: { referencePanel: active, direction: 'within' as const } } : {}),
  });
  syncStore();
}
