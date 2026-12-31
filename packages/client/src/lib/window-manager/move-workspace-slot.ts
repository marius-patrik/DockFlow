import type { WorkspaceSlot } from './workspace-model';

/** Move a slot one step; null at the ends or for an unknown id. */
export function moveWorkspaceSlot(
  workspaces: WorkspaceSlot[],
  id: string,
  delta: -1 | 1,
): WorkspaceSlot[] | null {
  const index = workspaces.findIndex((slot) => slot.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= workspaces.length) return null;
  const next = [...workspaces];
  const current = next[index];
  const replacement = next[target];
  if (!current || !replacement) return null;
  next[index] = replacement;
  next[target] = current;
  return next;
}
