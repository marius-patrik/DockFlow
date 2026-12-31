import type { AuditClass } from './worktree-audit';

export function classifyWorktree(input: {
  branch: string | null;
  detached: boolean;
  prunable: boolean;
  pathExists: boolean;
  merged: boolean;
  dirty: boolean | null;
  ageDays: number | null;
  staleDays: number;
}): AuditClass {
  if (input.branch === 'main') return 'main';
  if (input.prunable || !input.pathExists) return 'prunable';
  if (input.detached || !input.branch) return 'detached';
  if (input.merged) return input.dirty ? 'merged-dirty' : 'safe-remove';
  if (input.ageDays !== null && input.ageDays > input.staleDays) return 'stale';
  return 'active';
}
