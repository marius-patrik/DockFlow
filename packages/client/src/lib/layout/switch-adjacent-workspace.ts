import { adjacentWorkspaceId } from '@/lib/window-manager/adjacent-workspace-id';
import { windowsMeta } from './set-windows-meta';
import { switchWorkspace } from './switch-workspace';

/** Switch to the next/previous workspace, wrapping around. */
export function switchAdjacentWorkspace(delta: -1 | 1): boolean {
  const id = adjacentWorkspaceId(windowsMeta.workspaces, windowsMeta.activeWorkspaceId, delta);
  return id ? switchWorkspace(id) : false;
}
