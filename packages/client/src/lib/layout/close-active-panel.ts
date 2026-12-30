import { recordClosedEditor } from './panels-record-closed-editor';
import { api } from './set-api';
import { syncStore } from './sync-store';

export function closeActivePanel() {
  const active = api?.activePanel;
  if (!active) return;
  recordClosedEditor(active);
  active.api.close();
  syncStore();
}
