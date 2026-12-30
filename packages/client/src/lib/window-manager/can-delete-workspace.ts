import type { WorkspaceSlot } from './workspace-model';

/**
 * A workspace can be deleted when it is not the last one and not
 * active. Its pending panels and any window rules pointing at it are
 * the caller's to clean up (rules lose their workspace, they do not
 * silently retarget).
 */
export function canDeleteWorkspace(
  workspaces: WorkspaceSlot[],
  activeId: string,
  id: string,
): boolean {
  return workspaces.length > 1 && id !== activeId && workspaces.some((slot) => slot.id === id);
}
