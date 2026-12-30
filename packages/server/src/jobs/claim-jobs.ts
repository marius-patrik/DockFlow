import { sql } from 'drizzle-orm';
import { type ClaimedJob, claimedJobFromRow, type JobsDb } from './job-types';

/**
 * Claim due jobs under a lease (`FOR UPDATE SKIP LOCKED`, so
 * concurrent workers partition the queue instead of contending).
 * Due means pending with `run_at` reached, or running with an
 * expired lease (the previous worker crashed or overran). Only
 * `kinds` the worker actually handles are claimed — an
 * unregistered kind stays pending and visible, mirroring the
 * outbox relay's topic rule. Order is priority first, then
 * earliest due, then id. Claiming increments `attempts`, so the
 * attempt budget is spent even if the worker dies mid-job; the
 * handler reads `workspaceId` off the claimed row and sets its
 * tenant context per job (§15), system jobs carry null.
 */
export async function claimJobs(
  db: JobsDb,
  input: {
    workerId: string;
    kinds: readonly string[];
    batchSize?: number;
    leaseMs?: number;
    now?: Date;
  },
): Promise<ClaimedJob[]> {
  if (input.kinds.length === 0) return [];
  const now = input.now ?? new Date();
  const leaseExpiresAt = new Date(now.getTime() + (input.leaseMs ?? 60_000));
  const result = await db.execute(sql`
    update jobs j
    set status = 'running',
        claimed_by = ${input.workerId},
        claimed_at = ${now},
        lease_expires_at = ${leaseExpiresAt},
        attempts = j.attempts + 1,
        updated_at = ${now}
    where j.id in (
      select id from jobs
      where kind in (${sql.join(
        input.kinds.map((kind) => sql`${kind}`),
        sql`, `,
      )})
        and ((status = 'pending' and run_at <= ${now})
          or (status = 'running' and lease_expires_at <= ${now}))
      order by priority desc, run_at, id
      limit ${input.batchSize ?? 10}
      for update skip locked
    )
    returning j.*
  `);
  return (result.rows as Array<Record<string, unknown>>).map(claimedJobFromRow);
}
