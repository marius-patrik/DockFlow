import type { WorkspaceSlot } from './workspace-model';

/**
 * Workspace management operations (slice 4): rename, reorder,
 * adjacent switching and delete guards as pure functions over the
 * slot list. Runtime wiring lives in packages/client/src/lib/layout.ts; the overview
 * and commands are thin callers. IDs never change — renaming or
 * reordering a workspace keeps window rules and pending panels valid.
 */

export const WORKSPACE_NAME_MAX = 40;

/** Trimmed, length-capped name, or null when nothing usable remains. */
export function normalizeWorkspaceName(name: string): string | null {
  const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, WORKSPACE_NAME_MAX).trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function renameWorkspaceSlot(
  workspaces: WorkspaceSlot[],
  id: string,
  name: string,
): WorkspaceSlot[] | null {
  const normalized = normalizeWorkspaceName(name);
  if (!normalized || !workspaces.some((slot) => slot.id === id)) return null;
  return workspaces.map((slot) => (slot.id === id ? { ...slot, name: normalized } : slot));
}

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

/** Slots that were never visited and hold nothing pending. */
export function isEmptyWorkspace(slot: WorkspaceSlot): boolean {
  return slot.blob === null && slot.pendingPanels.length === 0;
}
