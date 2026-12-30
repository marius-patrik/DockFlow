import type { WorkspaceSlot } from './workspace-model';

/** Slots that were never visited and hold nothing pending. */
export function isEmptyWorkspace(slot: WorkspaceSlot): boolean {
  return slot.blob === null && slot.pendingPanels.length === 0;
}
