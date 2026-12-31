import { activeFilePathFromPanelId } from './active-file-path-from-panel-id';
import { useAppStore } from './app-store';

/** Reactive active-file path (see activeFilePathFromPanelId). */
export function useActiveFilePath(): string | null {
  return useAppStore((state) => activeFilePathFromPanelId(state.activePanelId));
}
