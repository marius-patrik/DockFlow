import type {
  DockviewApi,
  DockviewReadyEvent,
  IDockviewPanelProps,
  SerializedDockview,
} from 'dockview-react';
import { type ComponentType, createElement, type FunctionComponent, lazy, Suspense } from 'react';
import i18n from '@/i18n';
import { DataPanel } from '@/panels/DataPanel';
import { FileExplorerPanel } from '@/panels/FileExplorerPanel';
import { FlowPanel } from '@/panels/FlowPanel';
import { GitHubPanel } from '@/panels/GitHubPanel';
import { OverviewPanel } from '@/panels/OverviewPanel';
import { TerminalPanel } from '@/panels/TerminalPanel';
import { VirtualPanel } from '@/panels/VirtualPanel';
import { type LayoutBlob, registerEditorOpener, useAppStore } from '@/store/app-store';

function lazyPanel(
  loader: () => Promise<{ default: ComponentType }>,
  label: string,
): ComponentType {
  const Lazy = lazy(loader);
  // biome-ignore lint/correctness/noComponentHookFactories: registry is built once at module level
  return function LazyPanel() {
    return createElement(
      Suspense,
      { fallback: createElement('div', { className: 'p-4 text-sm text-muted-foreground' }, label) },
      createElement(Lazy),
    );
  };
}

export const PANEL_IDS = [
  'overview',
  'files',
  'git',
  'github',
  'editor',
  'flow',
  'data',
  'terminal',
  'components',
  'virtual',
] as const;

export type PanelId = (typeof PANEL_IDS)[number];

export interface PanelDefinition {
  id: PanelId;
  titleKey: string;
  component: ComponentType;
}

export const PANEL_REGISTRY: Record<PanelId, PanelDefinition> = {
  overview: { id: 'overview', titleKey: 'overview', component: OverviewPanel },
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
  flow: { id: 'flow', titleKey: 'flow', component: FlowPanel },
  data: { id: 'data', titleKey: 'data', component: DataPanel },
  terminal: { id: 'terminal', titleKey: 'terminal', component: TerminalPanel },
  components: {
    id: 'components',
    titleKey: 'components',
    component: lazyPanel(
      () =>
        import('@/panels/ComponentsPanel').then((module) => ({
          default: module.ComponentsPanel,
        })),
      'Loading components…',
    ),
  },
  virtual: { id: 'virtual', titleKey: 'virtual', component: VirtualPanel },
};

/** Component map for DockviewReact (component name === panel id). */
export const dockviewComponents: Record<
  string,
  FunctionComponent<IDockviewPanelProps>
> = Object.fromEntries(
  PANEL_IDS.map((id) => [
    id,
    PANEL_REGISTRY[id].component as FunctionComponent<IDockviewPanelProps>,
  ]),
);

export function panelTitle(id: string): string {
  const definition = PANEL_REGISTRY[id as PanelId];
  return definition ? i18n.t(definition.titleKey) : id;
}

let api: DockviewApi | null = null;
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

function syncStore() {
  if (!api) return;
  const store = useAppStore.getState();
  store.setPanelIds(api.panels.map((panel) => panel.id));
  store.setActivePanelId(api.activePanel?.id ?? null);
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

/** Apply a layout blob; returns false (leaving the default) on any failure. */
export function loadLayout(blob: unknown): boolean {
  if (!api || !isValidBlob(blob)) return false;
  applying = true;
  try {
    api.fromJSON(blob.layout as SerializedDockview);
    if (api.panels.length === 0) throw new Error('empty layout');
    retitlePanels();
    syncStore();
    return true;
  } catch {
    return false;
  } finally {
    applying = false;
  }
}

export function resetLayout() {
  if (!api) return;
  applying = true;
  try {
    api.clear();
    applyDefaultLayout(api);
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
    panel.api.setTitle(panelTitle(panel.id));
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

function applyDefaultLayout(dockview: DockviewApi) {
  const overview = addPanel('overview');
  if (!overview) return;
  addPanel('components', { referencePanel: overview, direction: 'within' });
  const flow = addPanel('flow', { referencePanel: overview, direction: 'right' });
  if (flow) addPanel('editor', { referencePanel: flow, direction: 'within' });
  const files = addPanel('files', { referencePanel: overview, direction: 'below' });
  if (files) {
    addPanel('git', { referencePanel: files, direction: 'within' });
    addPanel('github', { referencePanel: files, direction: 'within' });
  }
  if (flow) {
    const data = addPanel('data', { referencePanel: flow, direction: 'below' });
    if (data) addPanel('terminal', { referencePanel: data, direction: 'within' });
  }
  if (files) addPanel('virtual', { referencePanel: files, direction: 'below' });
  overview.api.setActive();
  void dockview;
}

/** Wire a ready Dockview instance: restore layout, mirror state, persist changes. */
export function initLayout(event: DockviewReadyEvent) {
  for (const disposable of disposables) disposable.dispose();
  disposables = [];
  api = event.api;

  registerEditorOpener(() => openPanel('editor'));

  const stored = useAppStore.getState().layoutBlob;
  if (!loadLayout(stored)) {
    applying = true;
    try {
      api.clear();
      applyDefaultLayout(api);
    } finally {
      applying = false;
    }
  }
  syncStore();

  disposables.push(
    api.onDidActivePanelChange(() => syncStore()),
    api.onDidAddPanel(() => syncStore()),
    api.onDidRemovePanel(() => syncStore()),
    api.onDidLayoutChange(() => schedulePersist()),
  );
}

export function openPanel(id: PanelId) {
  if (!api) return;
  const existing = api.getPanel(id);
  if (existing) {
    existing.api.setActive();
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

export async function popoutActivePanel(): Promise<boolean> {
  if (!api?.activePanel) return false;
  const opened = await api.addPopoutGroup(api.activePanel);
  syncStore();
  return opened;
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
