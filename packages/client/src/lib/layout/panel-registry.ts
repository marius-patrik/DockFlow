/**
 * Panel registry: ids, lazy panel components, Dockview component maps,
 * prefetch and titles. Split from layout.ts (god-file phase 2); the
 * layout engine in layout.ts re-exports this module so existing
 * `@/lib/layout` imports keep working.
 */

import type { IDockviewPanelProps } from 'dockview-react';
import { type ComponentType, createElement, type FunctionComponent } from 'react';
import { DockviewTab } from '@/components/DockviewTab';
import { PanelToolbar } from '@/components/GlobalToolbar';
import { PanelErrorBoundary } from '@/components/PanelStates';
import { DOCUMENT_FILE_COMPONENT, LEGACY_PDF_FILE_COMPONENT } from '@/lib/document';
import {
  BROWSER_PAGE_COMPONENT,
  EDITOR_FILE_COMPONENT,
  PANEL_IDS,
  type PanelId,
} from '@/lib/layout/panel-ids';
import { animatePanelOrigin } from '@/lib/motion-origin/animate-panel-origin';
import { takeMotionOrigin } from '@/lib/motion-origin/take-motion-origin';
import type { PrefetchStrategy } from '@/lib/prefetch-policy';
import {
  TERMINAL_SESSION_COMPONENT,
  TERMINAL_SESSION_PREFIX,
} from '@/lib/terminal-sessions/is-terminal-panel-id';
import { LazyPanelContent } from './panel-registry-lazy-panel-content';
import { panelSourceForId } from './panel-registry-panel-source-for-id';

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

export { PANEL_IDS, type PanelId };

/** Loads a panel chunk; resolves to the panel component as `default`. */
export type PanelLoader = () => Promise<{ default: unknown }>;

/** A lazy panel source: chunk loader plus its loading-skeleton label. */
export interface PanelSource {
  loader: PanelLoader;
  loadingLabel: string;
}

export const lazyComponentCache = new Map<PanelLoader, ComponentType<Record<string, unknown>>>();

/** Editor files are real Dockview tabs: one panel per file, id `editor:<path>`. */
export const EDITOR_FILE_PREFIX = 'editor:';

export { EDITOR_FILE_COMPONENT };

export const EDITOR_FILE_TAB = 'editor-file-tab';

export const BROWSER_PAGE_PREFIX = 'browser:';

export { BROWSER_PAGE_COMPONENT };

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
      import('@/panels/FileExplorerPanel').then((m) => ({ default: m.FileExplorerPanel })),
    loadingLabel: 'Loading Explorer…',
  },
  git: {
    id: 'git',
    titleKey: 'git',
    loader: () => import('@/panels/GitPanel').then((module) => ({ default: module.GitPanel })),
    loadingLabel: 'Loading Source Control…',
  },
  github: {
    id: 'github',
    titleKey: 'github',
    loader: () => import('@/panels/GitHubPanel').then((m) => ({ default: m.GitHubPanel })),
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
    loader: () => import('@/panels/AgentPanel').then((module) => ({ default: module.AgentPanel })),
    loadingLabel: 'Loading agent…',
  },
  browser: {
    id: 'browser',
    titleKey: 'browser.title',
    loader: () => import('@/panels/BrowserPanel').then((m) => ({ default: m.BrowserPanel })),
    loadingLabel: 'Loading browser…',
  },
  keychain: {
    id: 'keychain',
    titleKey: 'keychain.title',
    loader: () => import('@/panels/KeychainPanel').then((m) => ({ default: m.KeychainPanel })),
    loadingLabel: 'Loading keychain…',
  },
  document: {
    id: 'document',
    titleKey: 'document.title',
    loader: () =>
      import('@/store/register-document-host')
        .then(() => import('@/panels/DocumentPanel'))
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
    loader: () => import('@/panels/SlidePanel').then((m) => ({ default: m.SlidePanel })),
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
    loader: () => import('@/panels/TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
    loadingLabel: 'Loading terminal…',
  },
  problems: {
    id: 'problems',
    titleKey: 'problems.title',
    loader: () => import('@/panels/ProblemsPanel').then((m) => ({ default: m.ProblemsPanel })),
    loadingLabel: 'Loading Problems…',
  },
  remote: {
    id: 'remote',
    titleKey: 'remote.title',
    loader: () => import('@/panels/RemotePanel').then((m) => ({ default: m.RemotePanel })),
    loadingLabel: 'Loading Remote…',
  },
  blender: {
    id: 'blender',
    titleKey: 'blender',
    loader: () => import('@/panels/BlenderPanel').then((m) => ({ default: m.BlenderPanel })),
    loadingLabel: 'Loading 3D Model…',
  },
  kicad: {
    id: 'kicad',
    titleKey: 'kicad',
    loader: () => import('@/panels/KicadPanel').then((m) => ({ default: m.KicadPanel })),
    loadingLabel: 'Loading PCB…',
  },
  cad: {
    id: 'cad',
    titleKey: 'cad',
    loader: () => import('@/panels/CadPanel').then((m) => ({ default: m.CadPanel })),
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
      import('@/panels/SettingsPanel').then((module) => ({ default: module.SettingsPanel })),
    loadingLabel: 'Loading preferences…',
  },
  appearance: {
    id: 'appearance',
    titleKey: 'appearance',
    loader: () =>
      import('@/panels/AppearancePanel').then((module) => ({
        default: module.AppearancePanel,
      })),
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
export const DYNAMIC_PANEL_SOURCES = {
  browserPage: {
    loader: () => import('@/panels/BrowserPanel').then((m) => ({ default: m.BrowserPagePanel })),
    loadingLabel: 'Loading browser…',
  },
  documentFile: {
    loader: () =>
      import('@/store/register-document-host')
        .then(() => import('@/panels/DocumentPanel'))
        .then((m) => ({ default: m.DocumentFilePanel })),
    loadingLabel: 'Loading document…',
  },
  legacyDocument: {
    loader: () =>
      import('@/store/register-document-host')
        .then(() => import('@/panels/DocumentPanel'))
        .then((m) => ({ default: m.DocumentPanel })),
    loadingLabel: 'Loading document…',
  },
  searchEditor: {
    loader: () =>
      import('@/panels/SearchEditorPanel').then((m) => ({ default: m.SearchEditorPanel })),
    loadingLabel: 'Loading search editor…',
  },
  editorFile: {
    loader: () =>
      import('@/panels/EditorPanel').then((module) => ({ default: module.EditorFilePanel })),
    loadingLabel: 'Loading Monaco…',
  },
  terminalSession: {
    loader: () => import('@/panels/TerminalPanel').then((m) => ({ default: m.TerminalPanel })),
    loadingLabel: 'Loading terminal…',
  },
} satisfies Record<string, PanelSource>;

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

export const PANEL_PREFETCH: Record<PanelId, () => Promise<unknown>> = {
  files: () => import('@/panels/FileExplorerPanel'),
  settings: () => import('@/panels/SettingsPanel'),
  appearance: () => import('@/panels/AppearancePanel'),
  git: () => import('@/panels/GitPanel'),
  terminal: () => import('@/panels/TerminalPanel'),
  problems: () => import('@/panels/ProblemsPanel'),
  remote: () => import('@/panels/RemotePanel'),
  data: () => import('@/panels/DatabasePanel'),
  agent: () => import('@/panels/AgentPanel'),
  flow: () =>
    import('@/store/register-diagram-host').then(
      () => import('@dockflow/plugin-diagram/components/FlowPanel'),
    ),
  document: () => import('@/panels/DocumentPanel'),
  browser: () => import('@/panels/BrowserPanel'),
  keychain: () => import('@/panels/KeychainPanel'),
  github: () => import('@/panels/GitHubPanel'),
  illustrator: () => import('@dockflow/plugin-vector/components/IllustratorPanel'),
  image: () => import('@dockflow/plugin-image/components/ImagePanel'),
  kicad: () => import('@/panels/KicadPanel'),
  cad: () => import('@/panels/CadPanel'),
  blender: () => import('@/panels/BlenderPanel'),
  sheet: () =>
    import('@/store/register-sheet-host').then(
      () => import('@dockflow/plugin-sheet/components/SheetPanel'),
    ),
  slide: () => import('@/panels/SlidePanel'),
  music: () => import('@/panels/MusicPanel'),
  video: () => import('@/panels/VideoPanel'),
  layout: () =>
    import('@/store/register-shell-host').then(
      () => import('@dockflow/plugin-layout/components/LayoutEditorPanel'),
    ),
};

export const prefetchedPanels = new Set<PanelId>();

/** Default tab renderer for every panel (icon + title per tabDisplay setting). */
export const dockviewDefaultTabComponent = DockviewTab;
