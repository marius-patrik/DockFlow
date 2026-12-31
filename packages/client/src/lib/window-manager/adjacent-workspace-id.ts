import type { WorkspaceSlot } from './workspace-model';

/** Adjacent workspace id with wrap-around (desktop switch gesture). */
export function adjacentWorkspaceId(
  workspaces: WorkspaceSlot[],
  activeId: string,
  delta: -1 | 1,
): string | null {
  if (workspaces.length < 2) return null;
  const index = workspaces.findIndex((slot) => slot.id === activeId);
  if (index < 0) return workspaces[0]?.id ?? null;
  return workspaces[(index + delta + workspaces.length) % workspaces.length]?.id ?? null;
}
