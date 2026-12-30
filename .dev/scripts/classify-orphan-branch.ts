import type { AuditClass } from './worktree-audit';

export function classifyOrphanBranch(merged: boolean): AuditClass {
  return merged ? 'orphan-merged' : 'orphan-unmerged';
}
