import { pathFromPanelId } from '@/lib/layout/path-from-panel-id';
import { keepEditorTabOpen } from './keep-editor-tab-open';
import { loadPinnedPanelIds } from './load-pinned-panel-ids';
import { saveLayout } from './save-layout';
import { savePinnedPanelIds } from './save-pinned-panel-ids';
import { api } from './set-api';
import { syncStore } from './sync-store';

/** Pin/unpin a tab (own state: Dockview PinnedTabs is enterprise-only;
 * bulk-close operations spare pinned tabs, tab shows pin marker). Pinning an editor
 * tab also makes it permanent (ends preview state). */
export function togglePinPanelById(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const pinnedSet = loadPinnedPanelIds();
  const next = !pinnedSet.has(id);
  if (next) pinnedSet.add(id);
  else pinnedSet.delete(id);
  savePinnedPanelIds();
  const path = pathFromPanelId(id);
  if (next && path) keepEditorTabOpen(path);
  syncStore();
  saveLayout();
}
