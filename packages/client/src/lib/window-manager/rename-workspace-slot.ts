import { normalizeWorkspaceName } from './normalize-workspace-name';
import type { WorkspaceSlot } from './workspace-model';

export function renameWorkspaceSlot(
  workspaces: WorkspaceSlot[],
  id: string,
  name: string,
): WorkspaceSlot[] | null {
  const normalized = normalizeWorkspaceName(name);
  if (!normalized || !workspaces.some((slot) => slot.id === id)) return null;
  return workspaces.map((slot) => (slot.id === id ? { ...slot, name: normalized } : slot));
}
