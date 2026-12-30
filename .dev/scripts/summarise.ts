import type { AuditClass, AuditRow } from './worktree-audit';

export function summarise(rows: AuditRow[]): Record<AuditClass, number> {
  const counts: Record<AuditClass, number> = {
    main: 0,
    active: 0,
    stale: 0,
    'safe-remove': 0,
    'merged-dirty': 0,
    'orphan-merged': 0,
    'orphan-unmerged': 0,
    prunable: 0,
    detached: 0,
  };
  for (const row of rows) counts[row.class]++;
  return counts;
}
