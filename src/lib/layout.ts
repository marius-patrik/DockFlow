import type {
  DockviewApi,
  DockviewReadyEvent,
  IDockviewPanelProps,
  SerializedDockview,
} from 'dockview-react';
import {
  type ComponentType,
  createElement,
  type FunctionComponent,
  lazy,
  Suspense,
  useSyncExternalStore,
} from 'react';
import { DockviewTab } from '@/components/DockviewTab';
import { PanelErrorBoundary } from '@/components/PanelStates';
import i18n from '@/i18n';
import {
  DOCUMENT_FILE_COMPONENT,
  documentPanelId,
  documentPathFromPanelId,
  LEGACY_PDF_FILE_COMPONENT,
} from '@/lib/document';
import { HEAVY_PANELS, type PrefetchStrategy, panelIdsForPrefetch } from '@/lib/prefetch-policy';
import { loadLocalSettings, updateSettingsValues } from '@/lib/settings';
import {
  type LayoutBlob,
  registerEditorOpener,
  type SecondaryPanelLocation,
  type SecondarySidebarSide,
  useAppStore,
} from '@/store/app-store';

export type { SecondaryPanelLocation, SecondarySidebarSide };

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
  'editor',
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
  'blender',
  'kicad',
  'cad',
  'music',
  'video',
  'settings',
] as const;

export const BROWSER_PAGE_PREFIX = 'browser:';
export const BROWSER_PAGE_COMPONENT = 'browser-page';
export function browserPanelId(id: string): string {
  return `${BROWSER_PAGE_PREFIX}${id}`;
}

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
      'Loading chat…',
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
  [BROWSER_PAGE_COMPONENT]: lazyPanel(
    () => import('@/panels/BrowserPanel').then((m) => ({ default: m.BrowserPagePanel })),
    'Loading browser…',
  ) as FunctionComponent<IDockviewPanelProps>,
  [DOCUMENT_FILE_COMPONENT]: lazyPanel(
    () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentFilePanel })),
    'Loading document…',
  ) as FunctionComponent<IDockviewPanelProps>,
  [LEGACY_PDF_FILE_COMPONENT]: lazyPanel(
    () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentFilePanel })),
    'Loading document…',
  ) as FunctionComponent<IDockviewPanelProps>,
  pdf: lazyPanel(
    () => import('@/panels/DocumentPanel').then((m) => ({ default: m.DocumentPanel })),
    'Loading document…',
  ) as FunctionComponent<IDockviewPanelProps>,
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
  editor: () => import('@/panels/EditorPanel'),
  git: () => import('@/panels/GitPanel'),
  terminal: () => import('@/panels/TerminalPanel'),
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
};

const prefetchedPanels = new Set<PanelId>();

/** Hover/focus intent prefetch: load one panel chunk right now. */
export function prefetchPanel(id: string): void {
  const loader = PANEL_PREFETCH[id as PanelId];
  if (!loader || prefetchedPanels.has(id as PanelId)) return;
  prefetchedPanels.add(id as PanelId);
  loader().catch(() => prefetchedPanels.delete(id as PanelId));
}

let prefetchStarted = false;
export function prefetchPanelsOnIdle(
  strategy: PrefetchStrategy = 'pinned',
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
  let index = 0;
  const next = () => {
    const id = queue[index++];
    if (!id) return;
    const load = () => {
      prefetchPanel(id);
      idle(next);
    };
    // Heavy chunks wait two extra idle rounds unless prefetching all.
    if (HEAVY_PANELS.has(id) && strategy !== 'all') idle(() => idle(load));
    else load();
  };
  // Latency first: never compete with initial interaction; start late,
  // one chunk per idle period.
  window.setTimeout(() => idle(next), 6000);
}

/** Default tab renderer for every panel (icon + title per tabDisplay setting). */
export const dockviewDefaultTabComponent = DockviewTab;

export function panelTitle(id: string): string {
  const filePath = pathFromPanelId(id);
  if (filePath) return filePath.split('/').pop() ?? filePath;
  const docPath = documentPathFromPanelId(id);
  if (docPath) return docPath.split('/').pop() ?? docPath;
  if (id.startsWith(BROWSER_PAGE_PREFIX)) return i18n.t('browser.title');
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

// --- secondary edge areas ----------------------------------------------------
// Two Dockview edge groups (built-in EdgeGroup module in dockview-core
// 8.11, not enterprise: AutoHide/AutoEdgeGroup are, and are not used):
// the secondary PANEL (bottom/right/left/top, `general.
// secondaryPanelLocation`) and the secondary SIDEBAR (left/right only,
// `general.secondarySidebarSide`, independent of the main sidebar's
// side). Same Dockview instance as the main grid, so tab drag between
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
  defaultSize: (location) => SECONDARY_DEFAULT_SIZE[location],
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
    const width = loadLocalSettings().values['general.secondarySidebarWidth'];
    return typeof width === 'number' && width >= EDGE_MIN_SIZE
      ? Math.round(width)
      : SECONDARY_SIDEBAR_DEFAULT_WIDTH;
  },
  settingLocation: () =>
    loadLocalSettings().values['general.secondarySidebarSide'] === 'right' ? 'right' : 'left',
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
      persistSetting('general.secondarySidebarSide', location);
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
    registerEditorOpener((path) => openFileInEditor(path));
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
  const initialSize = size > EDGE_MIN_SIZE ? Math.round(size) : area.defaultSize(location);

  area.moving = true;
  try {
    const groupApi = api.addEdgeGroup(location, {
      // Location-suffixed: during a move the old group (same base id)
      // still exists until its panels are transferred, and group ids
      // must be unique. Target suffix always differs from the source.
      id: existing ? `${area.groupId}-${location}` : area.groupId,
      initialSize,
      minimumSize: EDGE_MIN_SIZE,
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

/** Apply the configured secondary-sidebar width live (setting change):
 * resizes the group when it exists and is open; otherwise the width
 * is the initial size on first open (see sidebarArea.defaultSize). */
export function setSecondarySidebarWidth(width: number) {
  if (!api || !Number.isFinite(width)) return;
  const group = areaGroup(sidebarArea);
  if (!group || areaState(sidebarArea) !== 'open') return;
  group.api.setSize({ width: Math.max(EDGE_MIN_SIZE, Math.round(width)) });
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
      floatingGroups?: Array<{ position?: Record<string, unknown> }>;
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
      !panel.id.startsWith(BROWSER_PAGE_PREFIX)
    )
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

/** Wire a ready Dockview instance: restore layout, mirror state, persist changes. */
export function initLayout(event: DockviewReadyEvent) {
  for (const disposable of disposables) disposable.dispose();
  disposables = [];
  lastOpenTarget = null;
  panelArea.wasOpen = false;
  sidebarArea.wasOpen = false;
  api = event.api;
  globalSlot.__dockflowApi = api;

  registerEditorOpener((path) => openFileInEditor(path));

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

export function closePanelById(id: string) {
  api?.getPanel(id)?.api.close();
  syncStore();
}

/** Tab context-menu operations, all by panel id so right-clicking a
 * non-active tab acts on THAT tab, never the active one. */
export function activatePanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  revealPanel(panel);
  syncStore();
}

export function closeOtherPanels(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  for (const other of [...panel.group.panels]) {
    if (other.id !== id) other.api.close();
  }
  panel.api.setActive();
  syncStore();
}

export function closePanelsToRight(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const panels = panel.group.panels;
  const index = panels.findIndex((entry) => entry.id === id);
  for (const other of panels.slice(index + 1)) other.api.close();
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

/** Open (or focus) the editor tab for a file. */
export function openFileInEditor(path: string) {
  if (!api) return;
  const id = editorPanelId(path);
  const existing = api.getPanel(id);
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
