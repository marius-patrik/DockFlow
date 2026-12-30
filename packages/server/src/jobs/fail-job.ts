import { sql } from 'drizzle-orm';
import type { JobsDb } from './job-types';

/** Exponential retry delay for a spent attempt count, capped. */
export function jobBackoffMs(attempts: number, baseMs = 1_000, capMs = 5 * 60_000): number {
  return Math.min(capMs, baseMs * 2 ** Math.max(0, attempts - 1));
}

/**
 * Fail a claimed job: back to `pending` with `run_at` pushed out
 * by exponential backoff while attempts remain, or
 * `dead_letter` (with `last_error` kept for the operator) once
 * the attempt budget is spent — never silently dropped. Only the
 * lease holder can fail it, same guard as completion. Returns
 * the resulting status, or null when the caller no longer holds
 * the lease. `attempts` was already incremented at claim time,
 * so the budget counts executions, including crashed ones.
 */
export async function failJob(
  db: JobsDb,
  input: { jobId: number; workerId: string; error: string; now?: Date },
): Promise<'pending' | 'dead_letter' | null> {
  const now = input.now ?? new Date();
  const result = await db.execute(sql`
    update jobs
    set status = case when attempts >= max_attempts then 'dead_letter' else 'pending' end,
        dead_lettered_at = case when attempts >= max_attempts then ${now}::timestamptz else null end,
        run_at = case when attempts >= max_attempts then run_at
          else ${now}::timestamptz + (least(300000, 1000 * power(2, greatest(attempts - 1, 0))) || ' milliseconds')::interval end,
        claimed_by = null, claimed_at = null, lease_expires_at = null,
        last_error = ${input.error.slice(0, 2000)},
        updated_at = ${now}::timestamptz
    where id = ${input.jobId} and status = 'running' and claimed_by = ${input.workerId}
    returning status
  `);
  const row = result.rows[0] as { status?: string } | undefined;
  return row?.status === 'pending' || row?.status === 'dead_letter' ? row.status : null;
}
