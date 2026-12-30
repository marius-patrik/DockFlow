import { closableTabIds } from '@/lib/closable-tab-ids';
import { loadPinnedPanelIds } from './load-pinned-panel-ids';
import { recordClosedEditor } from './panels-record-closed-editor';
import { api } from './set-api';
import { syncStore } from './sync-store';

export function closeOtherPanels(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const pinned = loadPinnedPanelIds();
  const closable = new Set(
    closableTabIds(
      panel.group.panels.map((p) => p.id),
      pinned,
      id,
    ),
  );
  for (const other of [...panel.group.panels]) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  panel.api.setActive();
  syncStore();
}
