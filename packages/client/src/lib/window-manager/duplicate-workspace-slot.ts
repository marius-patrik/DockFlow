import { duplicateWorkspaceName } from './duplicate-workspace-name';
import type { WorkspaceSlot } from './workspace-model';

/** Insert a copy of `source` (new id/name, same blob+layout) after it. */
export function duplicateWorkspaceSlot(
  workspaces: WorkspaceSlot[],
  sourceId: string,
  newId: string,
  blob: unknown,
): WorkspaceSlot[] | null {
  const index = workspaces.findIndex((slot) => slot.id === sourceId);
  if (index < 0 || workspaces.some((slot) => slot.id === newId)) return null;
  const source = workspaces[index];
  if (!source) return null;
  const copy: WorkspaceSlot = {
    id: newId,
    name: duplicateWorkspaceName(workspaces, source),
    blob,
    pendingPanels: [],
    tilingLayout: source.tilingLayout,
  };
  return [...workspaces.slice(0, index + 1), copy, ...workspaces.slice(index + 1)];
}
