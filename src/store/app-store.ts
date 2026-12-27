import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Versioned Dockview layout blob, persisted locally and synced to Postgres. */
export interface LayoutBlob {
  version: 1;
  layout: unknown;
}

interface AppState {
  counter: number;
  selectedNode: string | null;
  /** Id of the currently active Dockview panel, mirrored from Dockview events. */
  activePanelId: string | null;
  /** Ids of all currently open Dockview panels. */
  panelIds: string[];
  /** Project-relative path of the file open in the editor panel. */
  selectedFile: string | null;
  /** Last known layout (localStorage-persisted, account-synced). */
  layoutBlob: LayoutBlob | null;
  /** ISO timestamp of the last layout save (local or server). */
  layoutUpdatedAt: string | null;
  /** Whether the global sign-in dialog is open. */
  authDialogOpen: boolean;
  increment: () => void;
  reset: () => void;
  selectNode: (id: string | null) => void;
  setActivePanelId: (id: string | null) => void;
  setPanelIds: (ids: string[]) => void;
  setSelectedFile: (path: string | null) => void;
  /** Select a file and open/focus the editor panel. */
  openFile: (path: string) => void;
  setLayoutBlob: (blob: LayoutBlob | null, updatedAt?: string | null) => void;
  setAuthDialogOpen: (open: boolean) => void;
}

/**
 * The layout module registers how to open/focus the editor panel here, so the
 * store does not need to import the layout module (which imports the store).
 */
let editorOpener: (() => void) | null = null;

export function registerEditorOpener(opener: (() => void) | null) {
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
      layoutBlob: null,
      layoutUpdatedAt: null,
      authDialogOpen: false,
      increment: () => set((state) => ({ counter: state.counter + 1 })),
      reset: () => set({ counter: 0 }),
      selectNode: (id) => set({ selectedNode: id }),
      setActivePanelId: (id) => set({ activePanelId: id }),
      setPanelIds: (ids) => set({ panelIds: ids }),
      setSelectedFile: (path) => set({ selectedFile: path }),
      openFile: (path) => {
        set({ selectedFile: path });
        editorOpener?.();
      },
      setLayoutBlob: (blob, updatedAt) =>
        set({
          layoutBlob: blob,
          layoutUpdatedAt: updatedAt === undefined ? new Date().toISOString() : updatedAt,
        }),
      setAuthDialogOpen: (open) => set({ authDialogOpen: open }),
    }),
    {
      name: 'dockflow-store',
      partialize: (state) => ({
        layoutBlob: state.layoutBlob,
        layoutUpdatedAt: state.layoutUpdatedAt,
        selectedFile: state.selectedFile,
      }),
    },
  ),
);
