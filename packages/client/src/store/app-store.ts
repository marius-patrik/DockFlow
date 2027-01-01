import { requestIllustratorOpen } from '@dockflow/lib/illustrator-open-request';
import type { OmnibarLocation, TabDisplay } from '@dockflow/lib/shell-host/shell-host-types';
import {
  documentPathFromPanelId,
  openDocumentPath,
} from '@dockflow/plugin-document/functions/document';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_PINNED_PANELS } from '@/lib/default-pinned-panels';
import { routeForPath } from '@/lib/file-types';
import { defaultShellLayout, type ShellLayoutConfig } from '@/lib/shell-layout';
import { recordRecentEntity } from '@/lib/switcher/record-recent-entity';
import { keepPreviewOpen } from '../lib/keep-preview-open';
import { editorOpenerState } from './editor-opener-state';

export { editorOpenerState } from './editor-opener-state';

import { pushMru } from '../lib/push-mru';
import { toggleReadonlyPath } from '../lib/toggle-readonly-path';

/** Where the secondary panel area (Dockview edge group) sits. */
export type SecondaryPanelLocation = 'bottom' | 'right' | 'left' | 'top';

/** Which side the secondary sidebar (Dockview edge group) sits on.
 * Independent of the main sidebar's side (`appearance.sidebarPosition`). */
export type SecondarySidebarSide = 'left' | 'right';

/**
 * Versioned Dockview layout blob, persisted locally and synced to Postgres.
 * The secondary area's tabs/size/visibility ride inside `layout` itself
 * (Dockview serializes edge groups); `secondary` is the version-safe meta
 * the serialized form cannot express unambiguously (an empty secondary
 * auto-collapses, so "open but empty" needs this flag). Old blobs without
 * it load fine: open state is derived from the edge group, if any.
 */
export interface LayoutBlob {
  version: 1;
  layout: unknown;
  /**
   * Floating-group positions inside `layout` are viewport coordinates.
   * Absent on pre-fix blobs, whose positions were relative to the main
   * area; layout.ts offsets those by the main card's rect on load.
   */
  floatingCoords?: 'viewport';
  secondary?: {
    open: boolean;
    location: SecondaryPanelLocation;
    /** Expanded size in px along the location's axis, when known. */
    size?: number;
  };
  /** Same meta for the secondary sidebar edge group (see `secondary`). */
  /** Desktop window-manager meta (workspaces/float geometry/minimized/
   * always-on-top/tiling layout; .agents/requirements/desktop-tiling.md). */
  windows?: unknown;
  secondarySidebar?: {
    open: boolean;
    side: SecondarySidebarSide;
    /** Expanded width in px, when known. */
    size?: number;
  };
}

export type { OmnibarLocation, TabDisplay } from '@dockflow/lib/shell-host/shell-host-types';

/** Active repo (repo selector, .agents/requirements/repo-selector.md). */
export interface ActiveRepo {
  id: string;
  label: string;
  fullName: string | null;
}

interface AppState {
  /** Id of the currently active Dockview panel, mirrored from Dockview events. */
  activePanelId: string | null;
  /** Ids of all currently open Dockview panels. */
  panelIds: string[];
  /** Last focused editor file (derived from the active editor:<path> panel). */
  selectedFile: string | null;
  /** Paths with an open editor tab, mirrored from Dockview panels. */
  openFiles: string[];
  /** Recently opened editor files (most recent first), persisted. */
  recentFiles: string[];
  /** Unsaved-changes flag per open editor file. */
  dirtyFiles: Record<string, boolean>;
  /** Path of the preview (ephemeral) editor tab, if any
   * (`editor.previewTabs`); transient, never persisted. */
  previewFile: string | null;
  /** Ids of pinned Dockview panels, mirrored from Dockview's PinnedTabs
   * module (the flag itself serialises with the layout blob). */
  pinnedPanelIds: string[];
  /** Recently closed editor paths, most recent first (Ctrl+Shift+T);
   * persisted locally. */
  closedFiles: string[];
  /** Panel ids by activation recency, most recent first (Ctrl+Tab MRU
   * switcher); transient, never persisted. */
  panelMru: string[];
  /** Editor file paths toggled readonly (lock glyph, Monaco readOnly);
   * persisted locally. Dirty files refuse (see readonly-editor.ts). */
  readonlyFiles: string[];
  /** Last known layout (localStorage-persisted, account-synced). */
  layoutBlob: LayoutBlob | null;
  /** ISO timestamp of the last layout save (local or server). */
  layoutUpdatedAt: string | null;
  /** Whether the global sign-in dialog is open. */
  authDialogOpen: boolean;
  /** Where the omnibar (command palette button) lives. Mirrors the
   * `general.omnibarLocation` setting; persisted locally for instant apply. */
  omnibarLocation: OmnibarLocation;
  /** Dockview tab label mode. Mirrors `appearance.tabDisplay`; persisted locally. */
  tabDisplay: TabDisplay;
  /** Panel ids pinned in the sidebar, in order. Mirrors settings
   * `general.pinnedPanels`; persisted locally + account-synced via settings. */
  pinnedPanels: string[];
  /** Resolved UI theme after applying appearance.theme (incl. system). */
  resolvedTheme: 'dark' | 'light';
  /** Pending "open this diagram/table" requests from the location switcher. */
  /** Shell chrome layout (titlebar/statusbar/sidebar elements). Seeded from
   * location settings until edited; then persisted via settings record. */
  shellLayout: ShellLayoutConfig;
  /** True once the user has a stored shell layout (config wins over the
   * omnibar/language/settings location settings). */
  shellLayoutCustomized: boolean;
  shellEditMode: boolean;
  /** Zen mode: all shell chrome hidden, main area centred (transient). */
  zenMode: boolean;
  selectedShellInstance: string | null;
  /** Secondary panel area, mirrored from the Dockview edge group by
   * lib/layout (open = visible + expanded; tabs retained while closed).
   * Location mirrors `general.secondaryPanelLocation`. Persisted locally
   * for instant toggle icon/state; account copy rides the layout blob +
   * settings record. */
  secondaryOpen: boolean;
  secondaryLocation: SecondaryPanelLocation;
  secondaryEmpty: boolean;
  /** Expanded size in px along the location axis (0 until laid out). */
  secondarySize: number;
  /** Secondary sidebar area, mirrored the same way. Side mirrors
   * `general.secondarySidebarSide`; persisted locally, account copy
   * rides the layout blob + settings record. */
  secondarySidebarOpen: boolean;
  secondarySidebarSide: SecondarySidebarSide;
  secondarySidebarEmpty: boolean;
  /** Expanded width in px (0 until laid out). */
  secondarySidebarSize: number;
  /** Active repo context for Files/Git/GitHub/Terminal; server record
   * (repos.active) is authoritative, this mirror is persisted locally
   * for an instant status-bar label. */
  activeRepo: ActiveRepo;
  /** Pending "show this repo in GitHub" request (repo selector
   * open-in-app for uncloned repos; local active repo unchanged). */
  githubRepoRequest: { fullName: string; nonce: number } | null;
  /** Pending one-shot "reveal this file in Explorer" request (tab
   * context menu): FileTree expands ancestors + scrolls to the row
   * even when `explorer.autoReveal` is off. Transient, never
   * persisted; cleared when a different editor becomes active. */
  explorerRevealRequest: { path: string; nonce: number } | null;
  diagramRequest: { key: string | null; name: string; nonce: number } | null;
  dbTableRequest: { schema: string; table: string; nonce: number } | null;
  /** Table selected in the Database panel, mirrored for the location
   * breadcrumbs (UX §2); transient, never persisted. */
  activeDatabaseTable: { schema: string; table: string } | null;
  /** Pending one-shot "open this conversation" request (agent
   * completion/permission notification deep link). Transient. */
  conversationRequest: { id: number; nonce: number } | null;
  setActivePanelId: (id: string | null) => void;
  setPanelIds: (ids: string[]) => void;
  setSelectedFile: (path: string | null) => void;
  setOpenFiles: (paths: string[]) => void;
  setDirtyFile: (path: string, dirty: boolean) => void;
  /** Select a file and open/focus the editor panel. With preview tabs
   * on, opens as the preview tab unless `permanent` (double-click). */
  openFile: (path: string, options?: { permanent?: boolean }) => void;
  setPreviewFile: (path: string | null) => void;
  setPinnedPanelIds: (ids: string[]) => void;
  setClosedFiles: (paths: string[]) => void;
  /** Toggle a file readonly/writable; returns the refusal reason when
   * a dirty file refuses to become readonly, else null. */
  toggleReadonlyFile: (path: string) => 'dirty' | null;
  setLayoutBlob: (blob: LayoutBlob | null, updatedAt?: string | null) => void;
  setAuthDialogOpen: (open: boolean) => void;
  setOmnibarLocation: (location: OmnibarLocation) => void;
  setTabDisplay: (display: TabDisplay) => void;
  setPinnedPanels: (ids: string[]) => void;
  togglePinnedPanel: (id: string) => void;
  setResolvedTheme: (theme: 'dark' | 'light') => void;
  setShellLayout: (config: ShellLayoutConfig, customized: boolean) => void;
  setShellEditMode: (edit: boolean) => void;
  setZenMode: (zen: boolean) => void;
  setSelectedShellInstance: (instanceId: string | null) => void;
  setSecondaryState: (state: {
    open?: boolean;
    location?: SecondaryPanelLocation;
    empty?: boolean;
    size?: number;
  }) => void;
  setSecondarySidebarState: (state: {
    open?: boolean;
    side?: SecondarySidebarSide;
    empty?: boolean;
    size?: number;
  }) => void;
  setActiveRepo: (repo: ActiveRepo) => void;
  requestGithubRepo: (fullName: string) => void;
  requestExplorerReveal: (path: string) => void;
  requestDiagram: (key: string | null, name: string) => void;
  requestDbTable: (schema: string, table: string) => void;
  setActiveDatabaseTable: (table: { schema: string; table: string } | null) => void;
  requestConversation: (id: number, label?: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      activePanelId: null,
      panelIds: [],
      selectedFile: null,
      openFiles: [],
      recentFiles: [],
      dirtyFiles: {},
      previewFile: null,
      pinnedPanelIds: [],
      closedFiles: [],
      panelMru: [],
      readonlyFiles: [],
      layoutBlob: null,
      layoutUpdatedAt: null,
      authDialogOpen: false,
      omnibarLocation: 'header',
      tabDisplay: 'icon-text',
      pinnedPanels: [...DEFAULT_PINNED_PANELS],
      resolvedTheme: 'dark',
      shellLayout: defaultShellLayout(),
      shellLayoutCustomized: false,
      shellEditMode: false,
      zenMode: false,
      selectedShellInstance: null,
      secondaryOpen: false,
      secondaryLocation: 'bottom',
      secondaryEmpty: true,
      secondarySize: 0,
      secondarySidebarOpen: false,
      secondarySidebarSide: 'left',
      secondarySidebarEmpty: true,
      secondarySidebarSize: 0,
      activeRepo: { id: 'local:dockflow', label: 'dockflow', fullName: null },
      githubRepoRequest: null,
      explorerRevealRequest: null,
      diagramRequest: null,
      dbTableRequest: null,
      activeDatabaseTable: null,
      conversationRequest: null,
      setActivePanelId: (id) =>
        set((state) => {
          // A reveal request lives until a different file's editor
          // becomes active (revealing itself activates Files, whose
          // panel id carries no file path, so it never self-clears).
          const activePath = id?.startsWith('editor:')
            ? id.slice('editor:'.length)
            : documentPathFromPanelId(id);
          return {
            activePanelId: id,
            panelMru: pushMru(state.panelMru, id),
            explorerRevealRequest:
              activePath && state.explorerRevealRequest?.path !== activePath
                ? null
                : state.explorerRevealRequest,
          };
        }),
      setPanelIds: (ids) => set({ panelIds: ids }),
      setSelectedFile: (path) => set({ selectedFile: path }),
      setOpenFiles: (paths) =>
        set((state) => ({
          openFiles: paths,
          recentFiles: [
            ...paths,
            ...state.recentFiles.filter((entry) => !paths.includes(entry)),
          ].slice(0, 20),
        })),
      setDirtyFile: (path, dirty) =>
        set((state) => ({
          dirtyFiles:
            state.dirtyFiles[path] === dirty
              ? state.dirtyFiles
              : { ...state.dirtyFiles, [path]: dirty },
          // Editing a preview tab makes it permanent.
          previewFile: dirty ? keepPreviewOpen(state.previewFile, path) : state.previewFile,
        })),
      setPreviewFile: (path) => set({ previewFile: path }),
      setPinnedPanelIds: (ids) => set({ pinnedPanelIds: ids }),
      setClosedFiles: (paths) => set({ closedFiles: paths }),
      toggleReadonlyFile: (path) => {
        let refusal: 'dirty' | null = null;
        set((state) => {
          const result = toggleReadonlyPath(
            state.readonlyFiles,
            path,
            Boolean(state.dirtyFiles[path]),
          );
          refusal = result.refusal;
          return result.changed ? { readonlyFiles: result.paths } : {};
        });
        return refusal;
      },
      openFile: (path, options) => {
        // Canonical file-type routing (#1818): document and
        // illustrator files open in their panels, the rest in the
        // code editor.
        const route = routeForPath(path);
        if (route === 'document') {
          openDocumentPath(path);
          return;
        }
        if (route === 'illustrator') {
          requestIllustratorOpen(path);
          return;
        }
        set((state) => ({
          selectedFile: path,
          recentFiles: [path, ...state.recentFiles.filter((entry) => entry !== path)].slice(0, 20),
        }));
        editorOpenerState.current?.(path, options);
      },
      setLayoutBlob: (blob, updatedAt) =>
        set({
          layoutBlob: blob,
          layoutUpdatedAt: updatedAt === undefined ? new Date().toISOString() : updatedAt,
        }),
      setAuthDialogOpen: (open) => set({ authDialogOpen: open }),
      setOmnibarLocation: (location) => set({ omnibarLocation: location }),
      setTabDisplay: (display) => set({ tabDisplay: display }),
      setPinnedPanels: (ids) => set({ pinnedPanels: ids }),
      togglePinnedPanel: (id) =>
        set((state) => ({
          pinnedPanels: state.pinnedPanels.includes(id)
            ? state.pinnedPanels.filter((entry) => entry !== id)
            : [...state.pinnedPanels, id],
        })),
      setResolvedTheme: (theme) => set({ resolvedTheme: theme }),
      setShellLayout: (config, customized) =>
        set({ shellLayout: config, shellLayoutCustomized: customized }),
      setShellEditMode: (edit) =>
        set(edit ? { shellEditMode: true } : { shellEditMode: false, selectedShellInstance: null }),
      setSelectedShellInstance: (instanceId) => set({ selectedShellInstance: instanceId }),
      setZenMode: (zen) => set({ zenMode: zen }),
      setSecondaryState: (state) =>
        set({
          ...(state.open !== undefined ? { secondaryOpen: state.open } : {}),
          ...(state.location !== undefined ? { secondaryLocation: state.location } : {}),
          ...(state.empty !== undefined ? { secondaryEmpty: state.empty } : {}),
          ...(state.size !== undefined ? { secondarySize: state.size } : {}),
        }),
      setSecondarySidebarState: (state) =>
        set({
          ...(state.open !== undefined ? { secondarySidebarOpen: state.open } : {}),
          ...(state.side !== undefined ? { secondarySidebarSide: state.side } : {}),
          ...(state.empty !== undefined ? { secondarySidebarEmpty: state.empty } : {}),
          ...(state.size !== undefined ? { secondarySidebarSize: state.size } : {}),
        }),
      setActiveRepo: (repo) => set({ activeRepo: repo }),
      requestGithubRepo: (fullName) => set({ githubRepoRequest: { fullName, nonce: Date.now() } }),
      requestExplorerReveal: (path) => set({ explorerRevealRequest: { path, nonce: Date.now() } }),
      requestDiagram: (key, name) => {
        if (key) recordRecentEntity({ kind: 'diagram', id: key, label: name });
        set({ diagramRequest: { key, name, nonce: Date.now() } });
      },
      requestDbTable: (schema, table) => {
        recordRecentEntity({
          kind: 'table',
          id: `${schema}.${table}`,
          label: table,
          detail: schema,
        });
        set({ dbTableRequest: { schema, table, nonce: Date.now() } });
      },
      setActiveDatabaseTable: (table) => {
        if (table) {
          recordRecentEntity({
            kind: 'table',
            id: `${table.schema}.${table.table}`,
            label: table.table,
            detail: table.schema,
          });
        }
        set({ activeDatabaseTable: table });
      },
      requestConversation: (id, label) => {
        recordRecentEntity({ kind: 'chat', id: String(id), label: label?.trim() || `#${id}` });
        set({ conversationRequest: { id, nonce: Date.now() } });
      },
    }),
    {
      name: 'dockflow-store',
      partialize: (state) => ({
        layoutBlob: state.layoutBlob,
        layoutUpdatedAt: state.layoutUpdatedAt,
        selectedFile: state.selectedFile,
        omnibarLocation: state.omnibarLocation,
        tabDisplay: state.tabDisplay,
        pinnedPanels: state.pinnedPanels,
        panelMru: state.panelMru,
        recentFiles: state.recentFiles,
        closedFiles: state.closedFiles,
        readonlyFiles: state.readonlyFiles,
        secondaryOpen: state.secondaryOpen,
        secondaryLocation: state.secondaryLocation,
        secondarySize: state.secondarySize,
        secondarySidebarOpen: state.secondarySidebarOpen,
        secondarySidebarSide: state.secondarySidebarSide,
        secondarySidebarSize: state.secondarySidebarSize,
        activeRepo: state.activeRepo,
      }),
    },
  ),
);

/**
 * File path of the ACTIVE panel, derived from its Dockview id
 * (`editor:<path>`, `document:<path>`, legacy `pdf:<path>`); null when
 * the active panel is not a file editor. This — not the persisted
 * `selectedFile`, which is only ever set (never cleared on tab close /
 * switch to a non-editor panel) — is what file-tree/search/outline
 * highlighting must track, so closing or switching away from a file
 * tab clears its highlight immediately.
 */
export function activeFilePathFromPanelId(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id.startsWith('editor:')) return id.slice('editor:'.length);
  return documentPathFromPanelId(id);
}

/** Reactive active-file path (see activeFilePathFromPanelId). */
export function useActiveFilePath(): string | null {
  return useAppStore((state) => activeFilePathFromPanelId(state.activePanelId));
}
