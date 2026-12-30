import { windowsMeta } from './set-windows-meta';
import { switchWorkspace } from './switch-workspace';

export function switchWorkspaceByIndex(index: number): boolean {
  const slot = windowsMeta.workspaces[index];
  return slot ? switchWorkspace(slot.id) : false;
}
