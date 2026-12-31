import { PIPELINE_JOB_PRIORITY, type PipelineJob } from './video-pipeline';

/** Priority first, then per-account round-robin fairness, FIFO inside. */
export function orderPipelineJobs(jobs: PipelineJob[]): PipelineJob[] {
  const sorted = [...jobs].sort(
    (a, b) =>
      PIPELINE_JOB_PRIORITY[a.kind] - PIPELINE_JOB_PRIORITY[b.kind] ||
      a.queuedAtMs - b.queuedAtMs ||
      a.id.localeCompare(b.id),
  );
  const ordered: PipelineJob[] = [];
  let remaining = sorted;
  while (remaining.length > 0) {
    const bestPriority = PIPELINE_JOB_PRIORITY[remaining[0]!.kind];
    const tier = remaining.filter((j) => PIPELINE_JOB_PRIORITY[j.kind] === bestPriority);
    const accounts = [...new Set(tier.map((j) => j.accountId))];
    const picked: PipelineJob[] = [];
    const queues = new Map(accounts.map((a) => [a, tier.filter((j) => j.accountId === a)]));
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const account of accounts) {
        const next = queues.get(account)!.shift();
        if (next) {
          picked.push(next);
          progressed = true;
        }
      }
    }
    ordered.push(...picked);
    remaining = remaining.filter((j) => PIPELINE_JOB_PRIORITY[j.kind] !== bestPriority);
  }
  return ordered;
}
