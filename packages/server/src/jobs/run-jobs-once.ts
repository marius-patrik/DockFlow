import {
  DEFAULT_JOB_WORKER_CONFIG,
  type JobHandler,
  type JobHandlerContext,
  type JobsStore,
  type JobWorkerConfig,
  type JobWorkerRunResult,
} from './job-types';
import { validateJobHandlers } from './validate-job-handlers';

/**
 * One worker pass (database.md §15/§19): claim a batch of due jobs
 * whose kinds have registered handlers — unregistered kinds are
 * never claimed, they stay pending and visible — then run each
 * handler sequentially (export/erasure are heavy; parallelism is
 * more worker instances partitioning via SKIP LOCKED, not threads
 * racing inside one batch) and settle under the lease fence.
 * Handler success completes, handler failure retries with the
 * queue's exponential backoff or dead-letters at the attempt
 * budget, and a settle refused by the fence means another worker
 * owns the job now — counted, never overwritten.
 */
export async function runJobsOnce(
  store: JobsStore,
  handlers: readonly JobHandler[],
  options: {
    workerId: string;
    context: JobHandlerContext;
    config?: JobWorkerConfig;
    now?: Date;
  },
): Promise<JobWorkerRunResult> {
  validateJobHandlers(handlers);
  if (!options.workerId.trim() || options.workerId !== options.workerId.trim()) {
    throw new Error('jobs worker: workerId must be a non-empty exact identity');
  }
  const config = options.config ?? DEFAULT_JOB_WORKER_CONFIG;
  const result: JobWorkerRunResult = {
    claimed: 0,
    completed: 0,
    retried: 0,
    deadLettered: 0,
    fenced: 0,
  };
  if (handlers.length === 0) return result;
  const byKind = new Map(handlers.map((handler) => [handler.kind, handler]));
  const now = options.now ?? new Date();
  const claimed = await store.claim({
    workerId: options.workerId,
    kinds: [...byKind.keys()],
    batchSize: config.batchSize,
    leaseMs: config.leaseMs,
    now,
  });
  result.claimed = claimed.length;
  // The claim's RETURNING order is unspecified; execute in claim
  // order (priority, then due, then id) so an erasure queued
  // behind an export for the same workspace still runs first.
  claimed.sort(
    (a, b) => b.priority - a.priority || a.runAt.getTime() - b.runAt.getTime() || a.id - b.id,
  );
  for (const job of claimed) {
    const handler = byKind.get(job.kind);
    if (!handler) {
      // Claimed a kind this worker does not handle: a store bug.
      // Fail it back to pending visibly instead of completing work
      // that never ran.
      const settled = await store.fail({
        jobId: job.id,
        workerId: options.workerId,
        error: `jobs worker: no handler registered for kind ${job.kind}`,
        now: new Date(),
      });
      if (settled === null) result.fenced += 1;
      else if (settled === 'dead_letter') result.deadLettered += 1;
      else result.retried += 1;
      continue;
    }
    try {
      await handler.handle(job, options.context);
    } catch (error) {
      const settled = await store.fail({
        jobId: job.id,
        workerId: options.workerId,
        error: error instanceof Error ? error.message : String(error),
        now: new Date(),
      });
      if (settled === null) result.fenced += 1;
      else if (settled === 'dead_letter') result.deadLettered += 1;
      else result.retried += 1;
      continue;
    }
    const applied = await store.complete({
      jobId: job.id,
      workerId: options.workerId,
      now: new Date(),
    });
    if (applied) result.completed += 1;
    else result.fenced += 1;
  }
  return result;
}
