import { saveLayout } from './save-layout';
import { api } from './set-api';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { syncStore } from './sync-store';

/** Move a window's panel to another workspace (opens there on arrival). */
export function movePanelToWorkspace(id: string, workspaceId: string): boolean {
  const panel = api?.getPanel(id);
  if (!panel || workspaceId === windowsMeta.activeWorkspaceId) return false;
  if (!windowsMeta.workspaces.some((slot) => slot.id === workspaceId)) return false;
  setWindowsMeta({
    ...windowsMeta,
    workspaces: windowsMeta.workspaces.map((slot) =>
      slot.id === workspaceId
        ? { ...slot, pendingPanels: [...new Set([...slot.pendingPanels, id])] }
        : slot,
    ),
    minimized: windowsMeta.minimized.filter((entry) => entry.panelId !== id),
  });
  panel.api.close();
  syncStore();
  saveLayout();
  return true;
}
