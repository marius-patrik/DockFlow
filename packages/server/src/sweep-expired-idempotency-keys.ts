import { idempotencyKeys } from '@dockflow/client/db/idempotency-schema';
import { sql } from 'drizzle-orm';
import type { Db, IdempotencySweepResult } from './idempotency';

/**
 * Expiry sweep (issue #323): hard-delete keys past `expires_at` in
 * bounded batches (the expiry index serves the scan), so the table
 * holds only the live replay window. A key is replayable until its
 * expiry instant; the sweep deletes strictly past it, matching
 * `decideIdempotency`'s expired-proceeds rule. Safe to run
 * concurrently with claims: deleting an expired row and a claim
 * re-inserting the same (actor, key) serialize on the primary key.
 */
export async function sweepExpiredIdempotencyKeys(
  db: Db,
  options: { now?: Date; batchSize?: number; maxBatches?: number } = {},
): Promise<IdempotencySweepResult> {
  const now = options.now ?? new Date();
  const batchSize = options.batchSize ?? 1000;
  const maxBatches = options.maxBatches ?? 100;
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) {
    throw new Error(`idempotency sweep: invalid batchSize ${batchSize}`);
  }
  if (!Number.isSafeInteger(maxBatches) || maxBatches < 1) {
    throw new Error(`idempotency sweep: invalid maxBatches ${maxBatches}`);
  }
  let deleted = 0;
  let batches = 0;
  while (batches < maxBatches) {
    const rows = await db
      .delete(idempotencyKeys)
      .where(
        sql`(${idempotencyKeys.actorId}, ${idempotencyKeys.key}) in (
          select actor_id, key from ${idempotencyKeys}
          where ${idempotencyKeys.expiresAt} <= ${now}
          order by ${idempotencyKeys.expiresAt}
          limit ${batchSize}
        )`,
      )
      .returning({ key: idempotencyKeys.key });
    batches += 1;
    deleted += rows.length;
    if (rows.length < batchSize) break;
  }
  return { deleted, batches };
}
