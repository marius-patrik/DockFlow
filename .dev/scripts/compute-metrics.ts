import {
  type AutonomyMetrics,
  CONFLICT_REPAIR_RATE_WARN,
  type CommitRecord,
  FIX_RATE_WARN,
  REVERT_RATE_WARN,
} from './autonomy-metrics';
import { isConflictRepair } from './is-conflict-repair';
import { isFix } from './is-fix';
import { isRevert } from './is-revert';
import { mergeBranchName } from './merge-branch-name';

function rate(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}

export function computeMetrics(
  commits: CommitRecord[],
  options: { ref?: string; days?: number; now?: number; unmergedBranches?: number | null } = {},
): AutonomyMetrics {
  const days = options.days ?? 7;
  const now = options.now ?? Math.floor(Date.now() / 1000);
  const since = now - days * 86400;
  const window = commits.filter((c) => c.time >= since);
  const merges = window.filter((c) => c.parents.length >= 2);
  const branches = new Set(
    merges.map((c) => mergeBranchName(c.subject)).filter((b): b is string => b !== null),
  );
  const nonMerge = window.filter((c) => c.parents.length < 2);
  const reverts = nonMerge.filter((c) => isRevert(c.subject)).length;
  const fixes = nonMerge.filter((c) => !isRevert(c.subject) && isFix(c.subject)).length;
  const conflictRepairs = nonMerge.filter((c) => isConflictRepair(c.subject)).length;
  const metrics: AutonomyMetrics = {
    ref: options.ref ?? 'main',
    days,
    commits: window.length,
    merges: merges.length,
    mergesPerDay: days === 0 ? 0 : merges.length / days,
    branchesMerged: branches.size,
    reverts,
    revertRate: rate(reverts, merges.length),
    fixes,
    fixRate: rate(fixes, nonMerge.length),
    conflictRepairs,
    conflictRepairRate: rate(conflictRepairs, nonMerge.length),
    unmergedBranches: options.unmergedBranches ?? null,
    warnings: [],
  };
  if (metrics.revertRate > REVERT_RATE_WARN)
    metrics.warnings.push(
      `revert rate ${(metrics.revertRate * 100).toFixed(1)}% > ${REVERT_RATE_WARN * 100}% — integration is landing work that does not stick`,
    );
  if (metrics.fixRate > FIX_RATE_WARN)
    metrics.warnings.push(
      `fix rate ${(metrics.fixRate * 100).toFixed(1)}% > ${FIX_RATE_WARN * 100}% — verification before merge is missing defects`,
    );
  if (metrics.conflictRepairRate > CONFLICT_REPAIR_RATE_WARN)
    metrics.warnings.push(
      `conflict-repair rate ${(metrics.conflictRepairRate * 100).toFixed(1)}% > ${CONFLICT_REPAIR_RATE_WARN * 100}% — branches live too long or touch shared files`,
    );
  return metrics;
}
