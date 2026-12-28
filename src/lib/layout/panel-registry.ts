/**
 * Panel registry: ids, lazy panel components, Dockview component maps,
 * prefetch and titles. Split from layout.ts (god-file phase 2); the
 * layout engine in layout.ts re-exports this module so existing
 * `@/lib/layout` imports keep working.
 */
import type { IDockviewPanelProps } from 'dockview-react';
import { type ComponentType, createElement, type FunctionComponent, lazy, Suspense } from 'react';
import { DockviewTab } from '@/components/DockviewTab';
import { PanelToolbar } from '@/components/GlobalToolbar';
import { PanelErrorBoundary } from '@/components/PanelStates';
import i18n from '@/i18n';
import { createPrefetchScheduler } from '@/lib/create-prefetch-scheduler';
import {
  DOCUMENT_FILE_COMPONENT,
  documentPathFromPanelId,
  LEGACY_PDF_FILE_COMPONENT,
} from '@/lib/document';
import { HEAVY_PANELS, type PrefetchStrategy, panelIdsForPrefetch } from '@/lib/prefetch-policy';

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
          // Instant skeleton (not a blank/text-only wait) while the panel
          // chunk loads; the label stays for screen readers.
          fallback: createElement(
            'div',
            { className: 'flex h-full flex-col gap-3 p-4', role: 'status', 'aria-label': label },
            createElement('div', { className: 'h-4 w-40 animate-pulse rounded-md bg-muted' }),
            createElement('div', { className: 'min-h-0 flex-1 animate-pulse rounded-md bg-muted' }),
            createElement('p', { className: 'shrink-0 text-sm text-muted-foreground' }, label),
          ),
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
  'flow',
  'data',
  'chat',
  'browser',
  'keychain',
  'document',
  'image',
  'slide',
  'sheet',
  'illustrator',
  'terminal',
  'problems',
  'remote',
  'blender',
  'kicad',
  'cad',
  'music',
  'video',
  'settings',
  'layout',
  'appearance',
] as const;

export const BROWSER_PAGE_PREFIX = 'browser:';
export const BROWSER_PAGE_COMPONENT = 'browser-page';
/** Search editors are dynamic tabs: id `search:<id>`, spec in params. */
export const SEARCH_EDITOR_PREFIX = 'search:';
export const SEARCH_EDITOR_COMPONENT = 'search-editor';
export type PanelId = (typeof PANEL_IDS)[number];

export interface PanelDefinition {
  id: PanelId;
  titleKey: string;
  component: ComponentType;
}

export const PANEL_REGISTRY: Record<PanelId, PanelDefinition> = {
  files: {
    id: 'files',
    titleKey: 'files',
    component: lazyPanel(
      () => import('@/panels/FileExplorerPanel').then((m) => ({ default: m.FileExplorerPanel })),
      'Loading Explorer…',
    ),
  },
  git: {
    id: 'git',
    titleKey: 'git',
    component: lazyPanel(
      () => import('@/panels/GitPanel').then((module) => ({ default: module.GitPanel })),
      'Loading Source Control…',
    ),
  },
  github: {
    id: 'github',
    titleKey: 'github',
    component: lazyPanel(
      () => import('@/panels/GitHubPanel').then((m) => ({ default: m.GitHubPanel })),
      'Loading Repository…',
    ),
  },
  flow: {
    id: 'flow',
    // Panel id stays 'flow' for saved-layout / pinned / start-panel compat;
    // only the user-visible title is Diagram.
    titleKey: 'diagram',
    component: lazyPanel(
      () => import('@/panels/FlowPanel').then((module) => ({ default: module.FlowPanel })),
      'Loading Diagram…',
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
      'Loading agent…',
    ),
  },
  browser: {
    id: 'browser',
    titleKey: 'browser.title',
    component: lazyPanel(
      () => import('@/panels/BrowserPanel').then((m) => ({ default: m.BrowserPanel })),
      'Loading browser…',
    ),
  },
  keychain: {
    id: 'keychain',
    titleKey: 'keychain.title',
    component: lazyPanel(
      () => import('@/panels/KeychainPanel').then((m) => ({ default: m.KeychainPanel })),
      'Loading keychain…',
    ),
  },
  document: {
    id: 'document',
    titleKey: 'document.title',
    component: lazyPanel(
      () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentPanel })),
      'Loading document…',
    ),
  },
  image: {
    id: 'image',
    titleKey: 'image.title',
    component: lazyPanel(
      () => import('@/panels/ImagePanel').then((m) => ({ default: m.ImagePanel })),
      'Loading Image…',
    ),
  },
  slide: {
    id: 'slide',
    titleKey: 'slide.title',
    component: lazyPanel(
      () => import('@/panels/SlidePanel').then((m) => ({ default: m.SlidePanel })),
      'Loading Slide…',
    ),
  },
  sheet: {
    id: 'sheet',
    titleKey: 'sheet.title',
    component: lazyPanel(
      () => import('@/panels/SheetPanel').then((m) => ({ default: m.SheetPanel })),
      'Loading Sheet…',
    ),
  },
  illustrator: {
    id: 'illustrator',
    titleKey: 'illustrator',
    component: lazyPanel(
      () => import('@/panels/IllustratorPanel').then((m) => ({ default: m.IllustratorPanel })),
      'Loading Vector…',
    ),
  },
  terminal: {
    id: 'terminal',
    titleKey: 'terminal',
    component: lazyPanel(
      () => import('@/panels/TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
      'Loading terminal…',
    ),
  },
  problems: {
    id: 'problems',
    titleKey: 'problems.title',
    component: lazyPanel(
      () => import('@/panels/ProblemsPanel').then((m) => ({ default: m.ProblemsPanel })),
      'Loading Problems…',
    ),
  },
  remote: {
    id: 'remote',
    titleKey: 'remote.title',
    component: lazyPanel(
      () => import('@/panels/RemotePanel').then((m) => ({ default: m.RemotePanel })),
      'Loading Remote…',
    ),
  },
  blender: {
    id: 'blender',
    titleKey: 'blender',
    component: lazyPanel(
      () => import('@/panels/BlenderPanel').then((m) => ({ default: m.BlenderPanel })),
      'Loading 3D Model…',
    ),
  },
  kicad: {
    id: 'kicad',
    titleKey: 'kicad',
    component: lazyPanel(
      () => import('@/panels/KicadPanel').then((m) => ({ default: m.KicadPanel })),
      'Loading PCB…',
    ),
  },
  cad: {
    id: 'cad',
    titleKey: 'cad',
    component: lazyPanel(
      () => import('@/panels/CadPanel').then((m) => ({ default: m.CadPanel })),
      'Loading CAD…',
    ),
  },
  music: {
    id: 'music',
    titleKey: 'music.title',
    component: lazyPanel(
      () => import('@/panels/MusicPanel').then((m) => ({ default: m.MusicPanel })),
      'Loading Music…',
    ),
  },
  video: {
    id: 'video',
    titleKey: 'video.title',
    component: lazyPanel(
      () => import('@/panels/VideoPanel').then((m) => ({ default: m.VideoPanel })),
      'Loading Video…',
    ),
  },
  settings: {
    id: 'settings',
    titleKey: 'settings',
    component: lazyPanel(
      () => import('@/panels/SettingsPanel').then((module) => ({ default: module.SettingsPanel })),
      'Loading preferences…',
    ),
  },
  appearance: {
    id: 'appearance',
    titleKey: 'appearance',
    component: lazyPanel(
      () =>
        import('@/panels/AppearancePanel').then((module) => ({
          default: module.AppearancePanel,
        })),
      'Loading appearance…',
    ),
  },
  layout: {
    id: 'layout',
    titleKey: 'layoutEditor.title',
    component: lazyPanel(
      () =>
        import('@/panels/LayoutEditorPanel').then((module) => ({
          default: module.LayoutEditorPanel,
        })),
      'Loading layout editor…',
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
    // Every panel carries its own toolbar slot: PanelToolbar renders
    // only when the global toolbar is not visible (or always, per
    // general.panelToolbar), otherwise it is null and content fills.
    return createElement(
      'div',
      { className: 'flex h-full min-h-0 flex-col', 'data-panel-id': props.api.id },
      createElement(PanelToolbar, { panelId: props.api.id }),
      createElement(
        'div',
        { className: 'relative min-h-0 flex-1 [&>*]:h-full' },
        createElement(
          PanelErrorBoundary,
          { label },
          createElement(component as ComponentType<Record<string, unknown>>, {
            ...(props as unknown as Record<string, unknown>),
          }),
        ),
      ),
    );
  };
}

export const dockviewComponents: Record<string, FunctionComponent<IDockviewPanelProps>> = {
  ...Object.fromEntries(
    PANEL_IDS.map((id) => [id, withErrorBoundary(PANEL_REGISTRY[id].component, panelTitle(id))]),
  ),
  [BROWSER_PAGE_COMPONENT]: withErrorBoundary(
    lazyPanel(
      () => import('@/panels/BrowserPanel').then((m) => ({ default: m.BrowserPagePanel })),
      'Loading browser…',
    ),
    'Panel',
  ),
  [DOCUMENT_FILE_COMPONENT]: withErrorBoundary(
    lazyPanel(
      () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentFilePanel })),
      'Loading document…',
    ),
    'Panel',
  ),
  [LEGACY_PDF_FILE_COMPONENT]: withErrorBoundary(
    lazyPanel(
      () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentFilePanel })),
      'Loading document…',
    ),
    'Panel',
  ),
  // Legacy Code panel (saved layouts): restores as the unified
  // Document app in code mode (see document-code-merge plan).
  editor: withErrorBoundary(
    lazyPanel(
      () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentPanel })),
      'Loading document…',
    ),
    'Panel',
  ),
  pdf: withErrorBoundary(
    lazyPanel(
      () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentPanel })),
      'Loading document…',
    ),
    'Panel',
  ),
  [SEARCH_EDITOR_COMPONENT]: withErrorBoundary(
    lazyPanel(
      () => import('@/panels/SearchEditorPanel').then((m) => ({ default: m.SearchEditorPanel })),
      'Loading search editor…',
    ),
    'Panel',
  ),
  [EDITOR_FILE_COMPONENT]: withErrorBoundary(
    lazyPanel(
      () =>
        import('@/panels/EditorPanel').then((module) => ({
          default: module.EditorFilePanel,
        })),
      'Loading Monaco…',
    ),
    'Panel',
  ),
};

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
  files: () => import('@/panels/FileExplorerPanel'),
  settings: () => import('@/panels/SettingsPanel'),
  appearance: () => import('@/panels/AppearancePanel'),
  git: () => import('@/panels/GitPanel'),
  terminal: () => import('@/panels/TerminalPanel'),
  problems: () => import('@/panels/ProblemsPanel'),
  remote: () => import('@/panels/RemotePanel'),
  data: () => import('@/panels/DatabasePanel'),
  chat: () => import('@/panels/ChatPanel'),
  flow: () => import('@/panels/FlowPanel'),
  document: () => import('@/panels/DocumentPanel'),
  browser: () => import('@/panels/BrowserPanel'),
  keychain: () => import('@/panels/KeychainPanel'),
  github: () => import('@/panels/GitHubPanel'),
  illustrator: () => import('@/panels/IllustratorPanel'),
  image: () => import('@/panels/ImagePanel'),
  kicad: () => import('@/panels/KicadPanel'),
  cad: () => import('@/panels/CadPanel'),
  blender: () => import('@/panels/BlenderPanel'),
  sheet: () => import('@/panels/SheetPanel'),
  slide: () => import('@/panels/SlidePanel'),
  music: () => import('@/panels/MusicPanel'),
  video: () => import('@/panels/VideoPanel'),
  layout: () => import('@/panels/LayoutEditorPanel'),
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
  if (id === 'editor') return i18n.t('document.title');
  const definition = PANEL_REGISTRY[id as PanelId];
  return definition ? i18n.t(definition.titleKey) : id;
}
