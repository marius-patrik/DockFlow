import type { WorkspaceSlot } from './workspace-model';

/** Name for a duplicated workspace: "2 copy", "2 copy 2", … unused. */
export function duplicateWorkspaceName(workspaces: WorkspaceSlot[], source: WorkspaceSlot): string {
  const names = new Set(workspaces.map((slot) => slot.name));
  const base = `${source.name} copy`;
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}
