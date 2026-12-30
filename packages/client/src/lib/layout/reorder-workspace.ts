import { moveWorkspaceSlot } from '@/lib/window-manager/move-workspace-slot';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

/** Reorder a workspace one step (switch-by-number follows order). */
export function reorderWorkspace(id: string, delta: -1 | 1): boolean {
  const workspaces = moveWorkspaceSlot(windowsMeta.workspaces, id, delta);
  if (!workspaces) return false;
  setWindowsMeta({ ...windowsMeta, workspaces });
  saveLayout();
  return true;
}
