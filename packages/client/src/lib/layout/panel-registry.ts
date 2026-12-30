/**
 * Panel registry: ids, lazy panel components, Dockview component maps,
 * prefetch and titles. Split from layout.ts (god-file phase 2); the
 * layout engine in layout.ts re-exports this module so existing
 * `@/lib/layout` imports keep working.
 */

import {
  isTerminalPanelId,
  TERMINAL_SESSION_COMPONENT,
  TERMINAL_SESSION_PREFIX,
  terminalSessionNumber,
} from '@dockflow/lib/terminal-sessions/is-terminal-panel-id';
import {
  DOCUMENT_FILE_COMPONENT,
  documentPathFromPanelId,
  LEGACY_PDF_FILE_COMPONENT,
} from '@dockflow/plugin-document/functions/document';
import type { IDockviewPanelProps } from 'dockview-react';
import { type ComponentType, createElement, type FunctionComponent, lazy, Suspense } from 'react';
import { DockviewTab } from '@/components/DockviewTab';
import { PanelToolbar } from '@/components/GlobalToolbar';
import { PanelErrorBoundary } from '@/components/PanelStates';
import i18n from '@/i18n';
import { createPrefetchScheduler } from '@/lib/create-prefetch-scheduler';
import { PANEL_IDS, type PanelId } from '@/lib/layout/panel-ids';
import { animatePanelOrigin } from '@/lib/motion-origin/animate-panel-origin';
import { takeMotionOrigin } from '@/lib/motion-origin/take-motion-origin';
import { HEAVY_PANELS, type PrefetchStrategy, panelIdsForPrefetch } from '@/lib/prefetch-policy';

export { PANEL_IDS, type PanelId };

/** Loads a panel chunk; resolves to the panel component as `default`. */
export type PanelLoader = () => Promise<{ default: unknown }>;

/** A lazy panel source: chunk loader plus its loading-skeleton label. */
export interface PanelSource {
  loader: PanelLoader;
  loadingLabel: string;
}

const lazyComponentCache = new Map<PanelLoader, ComponentType<Record<string, unknown>>>();

/** The React.lazy component for a loader, created once per loader so its
 * identity (and loaded chunk) is stable across renders and panels. */
function lazyComponent(loader: PanelLoader): ComponentType<Record<string, unknown>> {
  let component = lazyComponentCache.get(loader);
  if (!component) {
    component = lazy(loader as () => Promise<{ default: ComponentType<Record<string, unknown>> }>);
    lazyComponentCache.set(loader, component);
  }
  return component;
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

export const BROWSER_PAGE_PREFIX = 'browser:';
export const BROWSER_PAGE_COMPONENT = 'browser-page';
/** Search editors are dynamic tabs: id `search:<id>`, spec in params. */
export const SEARCH_EDITOR_PREFIX = 'search:';
export const SEARCH_EDITOR_COMPONENT = 'search-editor';
/** Extra terminal sessions: id `terminal:<n>`, one PTY per tab/split. */
export { TERMINAL_SESSION_COMPONENT, TERMINAL_SESSION_PREFIX };

export interface PanelDefinition extends PanelSource {
  id: PanelId;
  titleKey: string;
}

export const PANEL_REGISTRY: Record<PanelId, PanelDefinition> = {
  files: {
    id: 'files',
    titleKey: 'files',
    loader: () =>
      import('@/store/register-explorer-host')
        .then(() => import('@dockflow/plugin-explorer/components/FileExplorerPanel'))
        .then((m) => ({ default: m.FileExplorerPanel })),
    loadingLabel: 'Loading Explorer…',
  },
  git: {
    id: 'git',
    titleKey: 'git',
    loader: () =>
      import('@/store/register-git-host')
        .then(() => import('@dockflow/plugin-git/components/GitPanel'))
        .then((module) => ({ default: module.GitPanel })),
    loadingLabel: 'Loading Source Control…',
  },
  github: {
    id: 'github',
    titleKey: 'github',
    loader: () =>
      import('@/store/register-forge-host')
        .then(() => import('@dockflow/plugin-forge/components/GitHubPanel'))
        .then((module) => ({ default: module.GitHubPanel })),
    loadingLabel: 'Loading Repository…',
  },
  flow: {
    id: 'flow',
    // Panel id stays 'flow' for saved-layout / pinned / start-panel compat;
    // only the user-visible title is Diagram.
    titleKey: 'diagram',
    loader: () =>
      import('@/store/register-diagram-host')
        .then(() => import('@dockflow/plugin-diagram/components/FlowPanel'))
        .then((module) => ({ default: module.FlowPanel })),
    loadingLabel: 'Loading Diagram…',
  },
  data: {
    id: 'data',
    titleKey: 'database',
    loader: () =>
      import('@/panels/DatabasePanel').then((module) => ({ default: module.DatabasePanel })),
    loadingLabel: 'Loading database…',
  },
  agent: {
    id: 'agent',
    titleKey: 'agent',
    loader: () =>
      import('@/store/register-agent-host')
        .then(() => import('@dockflow/plugin-agent/components/AgentPanel'))
        .then((module) => ({ default: module.AgentPanel })),
    loadingLabel: 'Loading agent…',
  },
  browser: {
    id: 'browser',
    titleKey: 'browser.title',
    loader: () =>
      import('@/store/register-browser-host')
        .then(() => import('@dockflow/plugin-browser/components/BrowserPanel'))
        .then((m) => ({ default: m.BrowserPanel })),
    loadingLabel: 'Loading browser…',
  },
  keychain: {
    id: 'keychain',
    titleKey: 'keychain.title',
    loader: () =>
      import('@/store/register-keychain-host')
        .then(() => import('@dockflow/plugin-keychain/components/KeychainPanel'))
        .then((m) => ({ default: m.KeychainPanel })),
    loadingLabel: 'Loading keychain…',
  },
  document: {
    id: 'document',
    titleKey: 'document.title',
    loader: () =>
      import('@/store/register-document-host')
        .then(() => import('@dockflow/plugin-document/components/DocumentPanel'))
        .then((m) => ({ default: m.DocumentPanel })),
    loadingLabel: 'Loading document…',
  },
  image: {
    id: 'image',
    titleKey: 'image.title',
    loader: () =>
      import('@/store/register-image-host')
        .then(() => import('@dockflow/plugin-image/components/ImagePanel'))
        .then((m) => ({ default: m.ImagePanel })),
    loadingLabel: 'Loading Image…',
  },
  slide: {
    id: 'slide',
    titleKey: 'slide.title',
    loader: () =>
      import('@/store/register-slide-host')
        .then(() => import('@dockflow/plugin-slide/components/SlidePanel'))
        .then((m) => ({ default: m.SlidePanel })),
    loadingLabel: 'Loading Slide…',
  },
  sheet: {
    id: 'sheet',
    titleKey: 'sheet.title',
    loader: () =>
      import('@/store/register-sheet-host')
        .then(() => import('@dockflow/plugin-sheet/components/SheetPanel'))
        .then((m) => ({ default: m.SheetPanel })),
    loadingLabel: 'Loading Sheet…',
  },
  illustrator: {
    id: 'illustrator',
    titleKey: 'illustrator',
    loader: () =>
      import('@/store/register-vector-host')
        .then(() => import('@dockflow/plugin-vector/components/IllustratorPanel'))
        .then((m) => ({ default: m.IllustratorPanel })),
    loadingLabel: 'Loading Vector…',
  },
  terminal: {
    id: 'terminal',
    titleKey: 'terminal',
    loader: () =>
      import('@/store/register-terminal-host')
        .then(() => import('@dockflow/plugin-terminal/components/TerminalPanel'))
        .then((m) => ({ default: m.TerminalPanel })),
    loadingLabel: 'Loading terminal…',
  },
  problems: {
    id: 'problems',
    titleKey: 'problems.title',
    loader: () =>
      import('@/store/register-code-host')
        .then(() => import('@dockflow/plugin-code/components/ProblemsPanel'))
        .then((m) => ({ default: m.ProblemsPanel })),
    loadingLabel: 'Loading Problems…',
  },
  remote: {
    id: 'remote',
    titleKey: 'remote.title',
    loader: () =>
      import('@/store/register-remote-host')
        .then(() => import('@dockflow/plugin-remote/components/RemotePanel'))
        .then((m) => ({ default: m.RemotePanel })),
    loadingLabel: 'Loading Remote…',
  },
  blender: {
    id: 'blender',
    titleKey: 'blender',
    loader: () =>
      import('@/store/register-3d-host')
        .then(() => import('@dockflow/plugin-3d/components/BlenderPanel'))
        .then((m) => ({ default: m.BlenderPanel })),
    loadingLabel: 'Loading 3D Model…',
  },
  kicad: {
    id: 'kicad',
    titleKey: 'kicad',
    loader: () =>
      import('@/store/register-pcb-host')
        .then(() => import('@dockflow/plugin-pcb/components/KicadPanel'))
        .then((m) => ({ default: m.KicadPanel })),
    loadingLabel: 'Loading PCB…',
  },
  cad: {
    id: 'cad',
    titleKey: 'cad',
    loader: () =>
      import('@/store/register-cad-host')
        .then(() => import('@dockflow/plugin-cad/components/CadPanel'))
        .then((m) => ({ default: m.CadPanel })),
    loadingLabel: 'Loading CAD…',
  },
  music: {
    id: 'music',
    titleKey: 'music.title',
    loader: () => import('@/panels/MusicPanel').then((m) => ({ default: m.MusicPanel })),
    loadingLabel: 'Loading Music…',
  },
  video: {
    id: 'video',
    titleKey: 'video.title',
    loader: () => import('@/panels/VideoPanel').then((m) => ({ default: m.VideoPanel })),
    loadingLabel: 'Loading Video…',
  },
  settings: {
    id: 'settings',
    titleKey: 'settings',
    loader: () =>
      import('@/store/register-preferences-host')
        .then(() => import('@dockflow/plugin-preferences/components/SettingsPanel'))
        .then((module) => ({ default: module.SettingsPanel })),
    loadingLabel: 'Loading preferences…',
  },
  appearance: {
    id: 'appearance',
    titleKey: 'appearance',
    loader: () =>
      import('@/store/register-appearance-host')
        .then(() => import('@dockflow/plugin-appearance/components/AppearancePanel'))
        .then((module) => ({ default: module.AppearancePanel })),
    loadingLabel: 'Loading appearance…',
  },
  layout: {
    id: 'layout',
    titleKey: 'layoutEditor.title',
    loader: () =>
      import('@/store/register-shell-host')
        .then(() => import('@dockflow/plugin-layout/components/LayoutEditorPanel'))
        .then((module) => ({ default: module.LayoutEditorPanel })),
    loadingLabel: 'Loading layout editor…',
  },
};

/** Dynamic panel sources, keyed by the id pattern that selects them.
 * Legacy Code/PDF panels (saved layouts) restore as the unified Document
 * app in code mode (see .agents/notes/requirements/document-code-merge.md). */
const DYNAMIC_PANEL_SOURCES = {
  browserPage: {
    loader: () =>
      import('@/store/register-browser-host')
        .then(() => import('@dockflow/plugin-browser/components/BrowserPanel'))
        .then((m) => ({ default: m.BrowserPagePanel })),
    loadingLabel: 'Loading browser…',
  },
  documentFile: {
    loader: () =>
      import('@/store/register-document-host')
        .then(() => import('@dockflow/plugin-document/components/DocumentPanel'))
        .then((m) => ({ default: m.DocumentFilePanel })),
    loadingLabel: 'Loading document…',
  },
  legacyDocument: {
    loader: () =>
      import('@/store/register-document-host')
        .then(() => import('@dockflow/plugin-document/components/DocumentPanel'))
        .then((m) => ({ default: m.DocumentPanel })),
    loadingLabel: 'Loading document…',
  },
  searchEditor: {
    loader: () =>
      import('@/store/register-explorer-host')
        .then(() => import('@dockflow/plugin-explorer/components/SearchEditorPanel'))
        .then((m) => ({ default: m.SearchEditorPanel })),
    loadingLabel: 'Loading search editor…',
  },
  editorFile: {
    loader: () =>
      import('@/store/register-code-host')
        .then(() => import('@/panels/EditorPanel'))
        .then((module) => ({ default: module.EditorFilePanel })),
    loadingLabel: 'Loading Monaco…',
  },
  terminalSession: {
    loader: () =>
      import('@/store/register-terminal-host')
        .then(() => import('@dockflow/plugin-terminal/components/TerminalPanel'))
        .then((m) => ({ default: m.TerminalPanel })),
    loadingLabel: 'Loading terminal…',
  },
} satisfies Record<string, PanelSource>;

/**
 * Resolve a panel instance id to its source. Dockview panel props carry
 * the instance id but not the component name it was created with, so
 * resolution follows the same id conventions as panelTitle and the
 * panel-creation paths: registry ids are exact, dynamic panels carry a
 * typed prefix (editor:<path>, search:<id>, browser:<id>,
 * document:<path>, pdf:<path>), and legacy editor/pdf ids are exact.
 */
function panelSourceForId(id: string): { source: PanelSource; boundaryLabel: string } | null {
  const definition = PANEL_REGISTRY[id as PanelId];
  if (definition) return { source: definition, boundaryLabel: panelTitle(id) };
  if (id.startsWith(EDITOR_FILE_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.editorFile, boundaryLabel: 'Panel' };
  if (id.startsWith(SEARCH_EDITOR_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.searchEditor, boundaryLabel: 'Panel' };
  if (id.startsWith(BROWSER_PAGE_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.browserPage, boundaryLabel: 'Panel' };
  if (documentPathFromPanelId(id))
    return { source: DYNAMIC_PANEL_SOURCES.documentFile, boundaryLabel: 'Panel' };
  if (id.startsWith(TERMINAL_SESSION_PREFIX))
    return { source: DYNAMIC_PANEL_SOURCES.terminalSession, boundaryLabel: panelTitle(id) };
  if (id === 'editor' || id === 'pdf')
    return { source: DYNAMIC_PANEL_SOURCES.legacyDocument, boundaryLabel: 'Panel' };
  return null;
}

/** Lazy panel content: error boundary plus instant skeleton (not a
 * blank/text-only wait) while the panel chunk loads; the label stays
 * for screen readers. */
function LazyPanelContent({
  source,
  panelProps,
}: {
  source: PanelSource;
  panelProps: Record<string, unknown>;
}) {
  const label = source.loadingLabel;
  return createElement(
    PanelErrorBoundary,
    { label: label.replace(/^Loading |…$/g, '') },
    createElement(
      Suspense,
      {
        fallback: createElement(
          'div',
          { className: 'flex h-full flex-col gap-3 p-4', role: 'status', 'aria-label': label },
          createElement('div', { className: 'h-4 w-40 animate-pulse rounded-md bg-muted' }),
          createElement('div', {
            className: 'min-h-0 flex-1 animate-pulse rounded-md bg-muted',
          }),
          createElement('p', { className: 'shrink-0 text-sm text-muted-foreground' }, label),
        ),
      },
      createElement(lazyComponent(source.loader), panelProps),
    ),
  );
}

/**
 * The one Dockview panel renderer: registry data decides which chunk
 * loads for a panel id. Every panel carries its own toolbar slot:
 * PanelToolbar renders only when the global toolbar is not visible (or
 * always, per general.panelToolbar), otherwise it is null and content
 * fills.
 */
function RegistryPanel(props: IDockviewPanelProps) {
  const resolved = panelSourceForId(props.api.id);
  return createElement(
    'div',
    {
      className: 'flex h-full min-h-0 flex-col',
      'data-panel-id': props.api.id,
      // Spatial continuity (UX §9): a panel opened from a dock icon,
      // tab or button grows from that control. Layout restores and
      // programmatic opens have no fresh origin and mount still.
      ref: (element: HTMLDivElement | null) => {
        if (!element) return;
        const origin = takeMotionOrigin(props.api.id);
        if (origin) animatePanelOrigin({ element, origin, direction: 'enter' });
      },
    },
    createElement(PanelToolbar, { panelId: props.api.id }),
    createElement(
      'div',
      { className: 'relative min-h-0 flex-1 [&>*]:h-full' },
      createElement(
        PanelErrorBoundary,
        { label: resolved?.boundaryLabel ?? 'Panel' },
        resolved
          ? createElement(LazyPanelContent, {
              source: resolved.source,
              panelProps: { ...(props as unknown as Record<string, unknown>) },
            })
          : createElement(
              'div',
              { role: 'alert', className: 'p-4 text-sm text-muted-foreground' },
              `Unknown panel: ${props.api.id}`,
            ),
      ),
    ),
  );
}

/** Component map for DockviewReact (component name === panel id, plus the
 * dynamic per-file editor component; saved layouts restore editor:<path>
 * panels through it, with the path in params). Every key renders through
 * RegistryPanel, which resolves the panel source from the instance id. */
export const dockviewComponents: Record<
  string,
  FunctionComponent<IDockviewPanelProps>
> = Object.fromEntries(
  [
    ...PANEL_IDS,
    BROWSER_PAGE_COMPONENT,
    DOCUMENT_FILE_COMPONENT,
    LEGACY_PDF_FILE_COMPONENT,
    'editor',
    'pdf',
    SEARCH_EDITOR_COMPONENT,
    EDITOR_FILE_COMPONENT,
    TERMINAL_SESSION_COMPONENT,
  ].map((key) => [key, RegistryPanel]),
);

export const dockviewTabComponents = {
  [EDITOR_FILE_TAB]: DockviewTab,
};

/**
 * Idle prefetch of panel chunks (perf budget: instant panel open;
 * IMPROVEMENTS P0 #4). Policy from `general.prefetchStrategy`:
 * pinned (default) / recents / all / off. Called once after the shell
 * is interactive; staggered one chunk per idle period so it never
 * competes with first paint or a user-initiated open. Heavy editor
 * chunks (>1 MB class: Monaco/Document/Diagram/Browser) go last and
 * wait extra idle rounds unless the strategy is 'all'. Hover/focus
 * intent (`prefetchPanel`) always wins immediately.
 */
export type { PrefetchStrategy };

const PANEL_PREFETCH: Record<PanelId, () => Promise<unknown>> = {
  files: () =>
    import('@/store/register-explorer-host').then(
      () => import('@dockflow/plugin-explorer/components/FileExplorerPanel'),
    ),
  settings: () =>
    import('@/store/register-preferences-host').then(
      () => import('@dockflow/plugin-preferences/components/SettingsPanel'),
    ),
  appearance: () =>
    import('@/store/register-appearance-host').then(
      () => import('@dockflow/plugin-appearance/components/AppearancePanel'),
    ),
  git: () =>
    import('@/store/register-git-host').then(
      () => import('@dockflow/plugin-git/components/GitPanel'),
    ),
  terminal: () =>
    import('@/store/register-terminal-host').then(
      () => import('@dockflow/plugin-terminal/components/TerminalPanel'),
    ),
  problems: () =>
    import('@/store/register-code-host').then(
      () => import('@dockflow/plugin-code/components/ProblemsPanel'),
    ),
  remote: () =>
    import('@/store/register-remote-host').then(
      () => import('@dockflow/plugin-remote/components/RemotePanel'),
    ),
  data: () => import('@/panels/DatabasePanel'),
  agent: () =>
    import('@/store/register-agent-host').then(
      () => import('@dockflow/plugin-agent/components/AgentPanel'),
    ),
  flow: () =>
    import('@/store/register-diagram-host').then(
      () => import('@dockflow/plugin-diagram/components/FlowPanel'),
    ),
  document: () =>
    import('@/store/register-document-host').then(
      () => import('@dockflow/plugin-document/components/DocumentPanel'),
    ),
  browser: () =>
    import('@/store/register-browser-host').then(
      () => import('@dockflow/plugin-browser/components/BrowserPanel'),
    ),
  keychain: () =>
    import('@/store/register-keychain-host').then(
      () => import('@dockflow/plugin-keychain/components/KeychainPanel'),
    ),
  github: () =>
    import('@/store/register-forge-host').then(
      () => import('@dockflow/plugin-forge/components/GitHubPanel'),
    ),
  illustrator: () => import('@dockflow/plugin-vector/components/IllustratorPanel'),
  image: () => import('@dockflow/plugin-image/components/ImagePanel'),
  kicad: () => import('@/panels/KicadPanel'),
  illustrator: () =>
    import('@/store/register-vector-host').then(
      () => import('@dockflow/plugin-vector/components/IllustratorPanel'),
    ),
  image: () =>
    import('@/store/register-image-host').then(
      () => import('@dockflow/plugin-image/components/ImagePanel'),
    ),
  kicad: () =>
    import('@/store/register-pcb-host').then(
      () => import('@dockflow/plugin-pcb/components/KicadPanel'),
  cad: () => import('@/panels/CadPanel'),
    ),
  cad: () =>
    import('@/store/register-cad-host').then(
      () => import('@dockflow/plugin-cad/components/CadPanel'),
  blender: () =>
    import('@/store/register-3d-host').then(
      () => import('@dockflow/plugin-3d/components/BlenderPanel'),
    ),
  sheet: () =>
    import('@/store/register-sheet-host').then(
      () => import('@dockflow/plugin-sheet/components/SheetPanel'),
    ),
  slide: () =>
    import('@/store/register-slide-host').then(
      () => import('@dockflow/plugin-slide/components/SlidePanel'),
    ),
  music: () => import('@/panels/MusicPanel'),
  video: () => import('@/panels/VideoPanel'),
  layout: () =>
    import('@/store/register-shell-host').then(
      () => import('@dockflow/plugin-layout/components/LayoutEditorPanel'),
    ),
};

const prefetchedPanels = new Set<PanelId>();

/** Hover/focus intent prefetch: load one panel chunk right now.
 * Resolves when the chunk settles so idle warming can stay sequential. */
export function prefetchPanel(id: string): Promise<void> {
  const loader = PANEL_PREFETCH[id as PanelId];
  if (!loader || prefetchedPanels.has(id as PanelId)) return Promise.resolve();
  prefetchedPanels.add(id as PanelId);
  return loader()
    .then(() => undefined)
    .catch(() => {
      prefetchedPanels.delete(id as PanelId);
    });
}

let prefetchStarted = false;
export function prefetchPanelsOnIdle(
  strategy: PrefetchStrategy = 'all',
  pinned: string[] = [],
  recents: string[] = [],
): void {
  if (prefetchStarted || typeof window === 'undefined') return;
  prefetchStarted = true;
  const queue = panelIdsForPrefetch(strategy, pinned, recents, PANEL_IDS) as PanelId[];
  if (queue.length === 0) return;
  const idle =
    'requestIdleCallback' in window
      ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 10000 })
      : (cb: () => void) => window.setTimeout(cb, 1500);
  // Latency first: never compete with initial interaction; start late,
  // one chunk per idle period, sequential — the next chunk waits for
  // the previous load to settle plus another idle period.
  const start = createPrefetchScheduler({
    queue,
    load: (id) => prefetchPanel(id),
    scheduleIdle: idle,
    isHeavy: (id) => HEAVY_PANELS.has(id),
    deferHeavy: strategy !== 'all',
  });
  window.setTimeout(start, 1500);
}

/** Default tab renderer for every panel (icon + title per tabDisplay setting). */
export const dockviewDefaultTabComponent = DockviewTab;

export function panelTitle(id: string): string {
  const filePath = pathFromPanelId(id);
  if (filePath) return filePath.split('/').pop() ?? filePath;
  const docPath = documentPathFromPanelId(id);
  if (docPath) return docPath.split('/').pop() ?? docPath;
  if (id.startsWith(BROWSER_PAGE_PREFIX)) return i18n.t('browser.title');
  if (id.startsWith(SEARCH_EDITOR_PREFIX)) return i18n.t('searchEditor.title');
  if (isTerminalPanelId(id)) {
    const number = terminalSessionNumber(id);
    return number !== null && number >= 2 ? `${i18n.t('terminal')} ${number}` : i18n.t('terminal');
  }
  if (id === 'editor') return i18n.t('document.title');
  const definition = PANEL_REGISTRY[id as PanelId];
  return definition ? i18n.t(definition.titleKey) : id;
}
