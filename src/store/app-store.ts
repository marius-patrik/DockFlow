import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Versioned Dockview layout blob, persisted locally and synced to Postgres. */
export interface LayoutBlob {
  version: 1;
  layout: unknown;
}

export type OmnibarLocation = 'header' | 'statusbar' | 'sidebar' | 'hidden' | 'floating';
export type TabDisplay = 'icon' | 'icon-text' | 'text';

interface AppState {
  counter: number;
  selectedNode: string | null;
  /** Id of the currently active Dockview panel, mirrored from Dockview events. */
  activePanelId: string | null;
  /** Ids of all currently open Dockview panels. */
  panelIds: string[];
  /** Last focused editor file (derived from the active editor:<path> panel). */
  selectedFile: string | null;
  /** Paths with an open editor tab, mirrored from Dockview panels. */
  openFiles: string[];
  /** Unsaved-changes flag per open editor file. */
  dirtyFiles: Record<string, boolean>;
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
  increment: () => void;
  reset: () => void;
  selectNode: (id: string | null) => void;
  setActivePanelId: (id: string | null) => void;
  setPanelIds: (ids: string[]) => void;
  setSelectedFile: (path: string | null) => void;
  setOpenFiles: (paths: string[]) => void;
  setDirtyFile: (path: string, dirty: boolean) => void;
  /** Select a file and open/focus the editor panel. */
  openFile: (path: string) => void;
  setLayoutBlob: (blob: LayoutBlob | null, updatedAt?: string | null) => void;
  setAuthDialogOpen: (open: boolean) => void;
  setOmnibarLocation: (location: OmnibarLocation) => void;
  setTabDisplay: (display: TabDisplay) => void;
}

/**
 * The layout module registers how to open/focus the editor panel here, so the
 * store does not need to import the layout module (which imports the store).
 */
let editorOpener: ((path: string) => void) | null = null;

export function registerEditorOpener(opener: ((path: string) => void) | null) {
  editorOpener = opener;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      counter: 0,
      selectedNode: null,
      activePanelId: null,
      panelIds: [],
      selectedFile: null,
      openFiles: [],
      dirtyFiles: {},
      layoutBlob: null,
      layoutUpdatedAt: null,
      authDialogOpen: false,
      omnibarLocation: 'header',
      tabDisplay: 'icon-text',
      increment: () => set((state) => ({ counter: state.counter + 1 })),
      reset: () => set({ counter: 0 }),
      selectNode: (id) => set({ selectedNode: id }),
      setActivePanelId: (id) => set({ activePanelId: id }),
      setPanelIds: (ids) => set({ panelIds: ids }),
      setSelectedFile: (path) => set({ selectedFile: path }),
      setOpenFiles: (paths) => set({ openFiles: paths }),
      setDirtyFile: (path, dirty) =>
        set((state) =>
          state.dirtyFiles[path] === dirty
            ? state
            : { dirtyFiles: { ...state.dirtyFiles, [path]: dirty } },
        ),
      openFile: (path) => {
        set({ selectedFile: path });
        editorOpener?.(path);
      },
      setLayoutBlob: (blob, updatedAt) =>
        set({
          layoutBlob: blob,
          layoutUpdatedAt: updatedAt === undefined ? new Date().toISOString() : updatedAt,
        }),
      setAuthDialogOpen: (open) => set({ authDialogOpen: open }),
      setOmnibarLocation: (location) => set({ omnibarLocation: location }),
      setTabDisplay: (display) => set({ tabDisplay: display }),
    }),
    {
      name: 'dockflow-store',
      partialize: (state) => ({
        layoutBlob: state.layoutBlob,
        layoutUpdatedAt: state.layoutUpdatedAt,
        selectedFile: state.selectedFile,
        omnibarLocation: state.omnibarLocation,
        tabDisplay: state.tabDisplay,
      }),
    },
  ),
);
