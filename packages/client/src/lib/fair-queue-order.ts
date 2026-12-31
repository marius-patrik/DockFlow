import type { TranscodeJob } from './video-performance';

/**
 * Fair queue order: round-robin across accounts (oldest job per
 * account first, then second-oldest, …) so one account's batch cannot
 * starve another's single job. Running jobs keep their slots; the
 * returned order is the queued jobs in start order.
 */
export function fairQueueOrder(jobs: TranscodeJob[]): string[] {
  const byAccount = new Map<string, TranscodeJob[]>();
  for (const job of jobs.filter((entry) => entry.state === 'queued')) {
    const list = byAccount.get(job.accountId) ?? [];
    list.push(job);
    byAccount.set(job.accountId, list);
  }
  for (const list of byAccount.values()) list.sort((a, b) => a.queuedAtMs - b.queuedAtMs);
  const order: string[] = [];
  let round = 0;
  for (;;) {
    let progressed = false;
    for (const list of byAccount.values()) {
      const job = list[round];
      if (job) {
        order.push(job.id);
        progressed = true;
      }
    }
    if (!progressed) return order;
    round += 1;
  }
}
