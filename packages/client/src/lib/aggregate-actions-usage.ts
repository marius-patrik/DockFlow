import {
  type ActionsUsage,
  RUNNER_MULTIPLIERS,
  type RunnerOs,
  type UsageJob,
} from '@dockflow/lib/github-actions';
import { runnerOsFromLabels } from './runner-os-from-labels';

/**
 * Aggregate billable minutes the way GitHub bills them: per job,
 * duration rounded up to the whole minute, multiplied by the runner
 * OS rate; self-hosted runners are free. Jobs without both
 * timestamps (queued/running/skipped) do not count.
 */
export function aggregateActionsUsage(jobs: UsageJob[]): ActionsUsage {
  const byOs = new Map<RunnerOs, { jobs: number; jobMinutes: number; billableMinutes: number }>();
  let counted = 0;
  for (const job of jobs) {
    if (!job.startedAt || !job.completedAt) continue;
    const ms = Date.parse(job.completedAt) - Date.parse(job.startedAt);
    if (!Number.isFinite(ms) || ms <= 0) continue;
    const os = runnerOsFromLabels(job.labels);
    const minutes = ms / 60_000;
    const billable = Math.ceil(minutes) * RUNNER_MULTIPLIERS[os];
    const entry = byOs.get(os) ?? { jobs: 0, jobMinutes: 0, billableMinutes: 0 };
    entry.jobs += 1;
    entry.jobMinutes += minutes;
    entry.billableMinutes += billable;
    byOs.set(os, entry);
    counted += 1;
  }
  const rows = [...byOs.entries()]
    .map(([os, entry]) => ({
      os,
      jobs: entry.jobs,
      jobMinutes: Math.round(entry.jobMinutes * 10) / 10,
      billableMinutes: entry.billableMinutes,
    }))
    .sort((a, b) => b.billableMinutes - a.billableMinutes);
  return {
    jobs: counted,
    jobMinutes: Math.round(rows.reduce((sum, row) => sum + row.jobMinutes, 0) * 10) / 10,
    billableMinutes: rows.reduce((sum, row) => sum + row.billableMinutes, 0),
    byOs: rows,
  };
}
