import { renameWorkspaceSlot } from '@/lib/window-manager/rename-workspace-slot';
import { saveLayout } from './save-layout';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';

/** Rename a workspace (id unchanged, so rules/pending stay valid). */
export function renameWorkspace(id: string, name: string): boolean {
  const workspaces = renameWorkspaceSlot(windowsMeta.workspaces, id, name);
  if (!workspaces) return false;
  setWindowsMeta({ ...windowsMeta, workspaces });
  saveLayout();
  return true;
}
