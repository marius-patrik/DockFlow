import { savedClosableTabIds } from '@/lib/saved-closable-tab-ids';
import { useAppStore } from '@/store/app-store';
import { loadPinnedPanelIds } from './load-pinned-panel-ids';
import { recordClosedEditor } from './panels-record-closed-editor';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Close every saved (clean, unpinned) editor tab in the group of the
 * tab `id` was invoked on. Dirty editors, pinned tabs and non-editor
 * panels stay; each closed editor joins the recently-closed stack. */
export function closeSavedPanels(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const dirtyPaths = new Set(
    Object.entries(useAppStore.getState().dirtyFiles)
      .filter(([, dirty]) => dirty)
      .map(([path]) => path),
  );
  const closable = new Set(
    savedClosableTabIds(
      panel.group.panels.map((p) => p.id),
      loadPinnedPanelIds(),
      dirtyPaths,
    ),
  );
  for (const other of [...panel.group.panels]) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  syncStore();
}
