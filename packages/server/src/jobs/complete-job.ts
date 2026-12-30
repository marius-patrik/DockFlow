import { sql } from 'drizzle-orm';
import type { JobsDb } from './job-types';

/**
 * Mark a claimed job completed. Only the lease holder can settle
 * it: a worker whose lease expired and whose job was re-claimed
 * gets `false` and its completion is discarded, so a slow worker
 * never overwrites the new owner's outcome. The row stays as the
 * completion record (hard-delete pruning is a retention job, not
 * the settle path) and its dedupe key frees for re-enqueue
 * because the active-unique covers pending/running only.
 */
export async function completeJob(
  db: JobsDb,
  input: { jobId: number; workerId: string; now?: Date },
): Promise<boolean> {
  const now = input.now ?? new Date();
  const result = await db.execute(sql`
    update jobs
    set status = 'completed',
        completed_at = ${now},
        claimed_by = null, claimed_at = null, lease_expires_at = null,
        last_error = null,
        updated_at = ${now}
    where id = ${input.jobId} and status = 'running' and claimed_by = ${input.workerId}
    returning id
  `);
  return result.rows.length > 0;
}
