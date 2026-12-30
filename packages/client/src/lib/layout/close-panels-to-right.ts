import { closableTabIds } from '@/lib/closable-tab-ids';
import { loadPinnedPanelIds } from './load-pinned-panel-ids';
import { recordClosedEditor } from './panels-record-closed-editor';
import { api } from './set-api';
import { syncStore } from './sync-store';

export function closePanelsToRight(id: string) {
  const panel = api?.getPanel(id);
  if (!panel) return;
  const panels = panel.group.panels;
  const index = panels.findIndex((entry) => entry.id === id);
  const pinned = loadPinnedPanelIds();
  const closable = new Set(
    closableTabIds(
      panels.slice(index + 1).map((p) => p.id),
      pinned,
      id,
    ),
  );
  for (const other of panels.slice(index + 1)) {
    if (closable.has(other.id)) {
      recordClosedEditor(other);
      other.api.close();
    }
  }
  syncStore();
}
