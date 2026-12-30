import { claimJobs } from './claim-jobs';
import { completeJob } from './complete-job';
import { failJob } from './fail-job';
import type { JobsDb, JobsStore } from './job-types';

/**
 * Production store: the lease claim/settle primitives over the
 * `jobs` table, shaped for `runJobsOnce` (mirrors the outbox
 * relay's `createDrizzleOutboxStore` seam).
 */
export function createJobsStore(db: JobsDb): JobsStore {
  return {
    claim: (input) => claimJobs(db, input),
    complete: (input) => completeJob(db, input),
    fail: (input) => failJob(db, input),
  };
}
