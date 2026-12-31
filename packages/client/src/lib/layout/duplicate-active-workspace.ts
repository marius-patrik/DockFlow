import { duplicateWorkspaceSlot } from '@/lib/window-manager/duplicate-workspace-slot';
import { nextWorkspace } from '@/lib/window-manager/next-workspace';
import { setWindowsMeta, windowsMeta } from './set-windows-meta';
import { switchWorkspace } from './switch-workspace';
import { strippedBlob } from './workspaces-stripped-blob';

/** Duplicate the active workspace (same layout) and switch to the copy. */
export function duplicateActiveWorkspace(): string | null {
  const slot = nextWorkspace(windowsMeta);
  const workspaces = duplicateWorkspaceSlot(
    windowsMeta.workspaces,
    windowsMeta.activeWorkspaceId,
    slot.id,
    strippedBlob(),
  );
  if (!workspaces) return null;
  setWindowsMeta({ ...windowsMeta, workspaces });
  switchWorkspace(slot.id);
  return slot.id;
}
