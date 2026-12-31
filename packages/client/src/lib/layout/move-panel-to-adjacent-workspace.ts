import { adjacentWorkspaceId } from '@/lib/window-manager/adjacent-workspace-id';
import { movePanelToWorkspace } from './move-panel-to-workspace';
import { windowsMeta } from './set-windows-meta';
import { switchWorkspace } from './switch-workspace';

/** Move a panel to the adjacent workspace and follow it there. */
export function movePanelToAdjacentWorkspace(id: string, delta: -1 | 1): boolean {
  const target = adjacentWorkspaceId(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, delta);
  if (!target || !movePanelToWorkspace(id, target)) return false;
  return switchWorkspace(target);
}
