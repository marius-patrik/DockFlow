/**
 * Panel registry: ids, lazy panel components, Dockview component maps,
 * prefetch and titles. Split from layout.ts (god-file phase 2); the
 * layout engine in layout.ts re-exports this module so existing
 * `@/lib/layout` imports keep working.
 */

import { terminalSessionNumber } from '@dockflow/lib/terminal-sessions/terminal-session-number';
import { documentPathFromPanelId } from '@dockflow/plugin-document/functions/document';
import type { SettingsPanelProps } from '@dockflow/plugin-preferences/components/SettingsPanel';
import {
  isTerminalPanelId,
  TERMINAL_SESSION_COMPONENT,
  TERMINAL_SESSION_PREFIX,
} from '@dockflow/plugin-terminal/functions/terminal-sessions/is-terminal-panel-id';
import type { IDockviewPanelProps } from 'dockview-react';
import {
  type ComponentType,
  createElement,
  type FunctionComponent,
  lazy,
  Suspense,
  useEffect,
  useRef,
} from 'react';
import { DockviewTab } from '@/components/DockviewTab';
import { PanelToolbar } from '@/components/GlobalToolbar';
import { PanelErrorBoundary } from '@/components/PanelStates';
import i18n from '@/i18n';
import { createPrefetchScheduler } from '@/lib/create-prefetch-scheduler';
import { applyPanelConstraints } from '@/lib/layout/apply-panel-constraints';
import { edgeThemeSize } from '@/lib/layout/edge-areas-edge-theme-size';
import { PANEL_MIN_HEIGHT_DEFAULT, PANEL_MIN_WIDTH_DEFAULT } from '@/lib/layout/panel-constraints';
import {
  BROWSER_PAGE_COMPONENT,
  BROWSER_PAGE_PREFIX,
  DOCKVIEW_COMPONENT_NAMES,
  EDITOR_FILE_COMPONENT,
  PANEL_IDS,
  type PanelId,
  SEARCH_EDITOR_COMPONENT,
  SEARCH_EDITOR_PREFIX,
} from '@/lib/layout/panel-ids';
import { animatePanelOrigin } from '@/lib/motion-origin/animate-panel-origin';
import { takeMotionOrigin } from '@/lib/motion-origin/take-motion-origin';
import { HEAVY_PANELS, type PrefetchStrategy, panelIdsForPrefetch } from '@/lib/prefetch-policy';

export {
  BROWSER_PAGE_COMPONENT,
  BROWSER_PAGE_PREFIX,
  DOCKVIEW_COMPONENT_NAMES,
  EDITOR_FILE_COMPONENT,
  PANEL_IDS,
  type PanelId,
  SEARCH_EDITOR_COMPONENT,
  SEARCH_EDITOR_PREFIX,
};

/** Loads a panel chunk; resolves to the panel component as `default`. */
export type PanelLoader = () => Promise<{ default: unknown }>;

/** A lazy panel source: chunk loader plus its loading-skeleton label. */
export interface PanelSource {
  loader: PanelLoader;
  loadingLabel: string;
}

export const lazyComponentCache = new Map<PanelLoader, ComponentType<Record<string, unknown>>>();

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
export const EDITOR_FILE_TAB = 'editor-file-tab';

export function editorPanelId(path: string): string {
  return `${EDITOR_FILE_PREFIX}${path}`;
}

export function pathFromPanelId(id: string | null | undefined): string | null {
  return id?.startsWith(EDITOR_FILE_PREFIX) ? id.slice(EDITOR_FILE_PREFIX.length) : null;
}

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
      import('@dockflow/plugin-explorer/components/FileExplorerPanel').then((m) => ({
        default: m.FileExplorerPanel,
      })),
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
      import('@dockflow/plugin-forge/components/GitHubPanel').then((m) => ({
        default: m.GitHubPanel,
      })),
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
      import('@dockflow/plugin-agent/components/AgentPanel').then((module) => ({
        default: module.AgentPanel,
      })),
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
  darkfactory: {
    id: 'darkfactory',
    titleKey: 'darkfactory',
    loader: () =>
      import('@/panels/DarkFactoryPanel').then((module) => ({
        default: module.DarkFactoryPanel,
      })),
    loadingLabel: 'Loading DarkFactory…',
  },
  keychain: {
    id: 'keychain',
    titleKey: 'keychain.title',
    loader: () =>
      import('@dockflow/plugin-keychain/components/KeychainPanel').then((m) => ({
        default: m.KeychainPanel,
      })),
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
  code: {
    id: 'code',
    titleKey: 'document.appModeCode',
    loader: () =>
      import('@/store/register-code-host')
        .then(() => import('@dockflow/plugin-code/components/EditorPanel'))
        .then((m) => ({ default: m.EditorPanel })),
    loadingLabel: 'Loading code…',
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
      import('@dockflow/plugin-remote/components/RemotePanel').then((m) => ({
        default: m.RemotePanel,
      })),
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
    loader: () =>
      import('@/store/register-music-host')
        .then(() => import('@dockflow/plugin-music/components/MusicPanel'))
        .then((m) => ({ default: m.MusicPanel })),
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
};

/** Dynamic panel sources, keyed by the id pattern that selects them.
 * The legacy Code panel (`editor`, saved layouts) restores as the Code
 * app; the legacy PDF panel restores as Document
 * (see .agents/requirements/document-code-merge.md). Legacy Appearance
 * / Layout editor panels restore as the one Settings app at the
 * matching section/view (settings-app.ts). */
export const DYNAMIC_PANEL_SOURCES = {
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
  legacyCode: {
    loader: () =>
      import('@/store/register-code-host')
        .then(() => import('@dockflow/plugin-code/components/EditorPanel'))
        .then((m) => ({ default: m.EditorPanel })),
    loadingLabel: 'Loading code…',
  },
  searchEditor: {
    loader: () =>
      import('@dockflow/plugin-explorer/components/SearchEditorPanel').then((m) => ({
        default: m.SearchEditorPanel,
      })),
    loadingLabel: 'Loading search editor…',
  },
  editorFile: {
    loader: () =>
      import('@/store/register-code-host')
        .then(() => import('@dockflow/plugin-code/components/EditorPanel'))
        .then((module) => ({ default: module.EditorFilePanel })),
    loadingLabel: 'Loading Monaco…',
  },
  legacyAppearance: {
    loader: () =>
      import('@/store/register-preferences-host')
        .then(() => import('@dockflow/plugin-preferences/components/SettingsPanel'))
        .then((module) => ({
          default: () =>
            createElement(module.SettingsPanel as ComponentType<SettingsPanelProps>, {
              initialSectionId: 'appearance',
            }),
        })),
    loadingLabel: 'Loading preferences…',
  },
  legacyLayout: {
    loader: () =>
      import('@/store/register-preferences-host')
        .then(() => import('@dockflow/plugin-preferences/components/SettingsPanel'))
        .then((module) => ({
          default: () =>
            createElement(module.SettingsPanel as ComponentType<SettingsPanelProps>, {
              initialView: 'layout-editor',
            }),
        })),
    loadingLabel: 'Loading preferences…',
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
  if (id === 'editor') return { source: DYNAMIC_PANEL_SOURCES.legacyCode, boundaryLabel: 'Panel' };
  if (id === 'pdf') return { source: DYNAMIC_PANEL_SOURCES.legacyDocument, boundaryLabel: 'Panel' };
  if (id === 'appearance')
    return { source: DYNAMIC_PANEL_SOURCES.legacyAppearance, boundaryLabel: panelTitle(id) };
  if (id === 'layout')
    return { source: DYNAMIC_PANEL_SOURCES.legacyLayout, boundaryLabel: panelTitle(id) };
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
  // Panel minimum size (#1842): every panel gets Dockview constraints
  // from the adjustable `--panel-min-width`/`--panel-min-height`
  // tokens, so no group can be sash-dragged or restored into a narrow
  // strip that fragments text and clips buttons. Applied here, the
  // one renderer every panel mounts through, so restored layouts are
  // re-clamped on mount too. Applied to the panel's group, the object
  // Dockview actually enforces constraints on — `props.api`'s own
  // setConstraints is a no-op in dockview 8.11.1 (see
  // apply-panel-constraints.ts). Re-read on every render
  // (profile/token edits re-render the shell), on location change
  // (grid <-> edge swaps which axis the edge token bounds) and on
  // group change (a moved panel must constrain its new group); the
  // ref keeps setConstraints to actual changes only, keyed by group
  // so the same values still land on a new group. Tokens are read via
  // edgeThemeSize directly rather than edge-areas' `edgeMinSize` to
  // avoid an import cycle (edge-areas -> sync -> this module); same
  // fallback and clamp as there.
  const appliedConstraints = useRef('');
  useEffect(() => {
    const apply = () => {
      const tokens = {
        minWidth: edgeThemeSize('--panel-min-width', PANEL_MIN_WIDTH_DEFAULT, 0, 640),
        minHeight: edgeThemeSize('--panel-min-height', PANEL_MIN_HEIGHT_DEFAULT, 0, 480),
        edgeMinSize: edgeThemeSize('--secondary-panel-min-size', 96, 48, 400),
      };
      const key = `${props.api.group.id}:${JSON.stringify(tokens)}:${JSON.stringify(props.api.location)}`;
      if (key === appliedConstraints.current) return;
      appliedConstraints.current = key;
      applyPanelConstraints(props.api, tokens);
    };
    apply();
    const locationSubscription = props.api.onDidLocationChange(apply);
    const groupSubscription = props.api.onDidGroupChange(apply);
    return () => {
      locationSubscription.dispose();
      groupSubscription.dispose();
    };
  });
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
> = Object.fromEntries(DOCKVIEW_COMPONENT_NAMES.map((key) => [key, RegistryPanel]));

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

export const prefetchedPanels = new Set<PanelId>();

/** Hover/focus intent prefetch: load one panel chunk right now.
 * Resolves when the chunk settles so idle warming can stay sequential. */
export function prefetchPanel(id: string): Promise<void> {
  // Derived from the registry (#1730): prefetch runs the exact loader
  // opening the panel runs, host registration included.
  const loader = PANEL_REGISTRY[id as PanelId]?.loader;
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
  if (id === 'editor') return i18n.t('document.appModeCode');
  // Legacy Appearance / Layout editor tabs are the one Settings app.
  if (id === 'appearance' || id === 'layout') return i18n.t('settings');
  const definition = PANEL_REGISTRY[id as PanelId];
  return definition ? i18n.t(definition.titleKey) : id;
}
