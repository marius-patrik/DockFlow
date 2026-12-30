import type { AccountErasureTransfer } from '../account-erasure';
import { enqueueJob } from './enqueue-job';
import { JOB_KINDS, type JobsExecutor } from './job-types';

/**
 * Queue an account erasure (database.md §2). The email re-type
 * confirmation and the fail-closed plan happen at enqueue (the
 * caller refuses before this runs); the payload carries ids only —
 * the account and its shared-workspace transfer targets — never the
 * confirmation or the email. The account id rides in the payload as
 * well as the `user_id` column because that column set-nulls when
 * the erasure deletes the user row: a re-claimed job (crash or lease
 * expiry after the erasure commit, before settle) must still know
 * whose filesystem root to finish removing before it no-ops.
 * Dedupe coalesces repeat requests into the active erasure, and
 * priority puts erasure ahead of exports/derivatives. The handler
 * re-plans at execution — install-owner and shared-workspace
 * ownership are re-checked against current facts; an already-erased
 * account completes as a no-op.
 */
export function enqueueAccountErasure(
  db: JobsExecutor,
  input: {
    userId: string;
    transfers?: readonly AccountErasureTransfer[];
    requestId?: string | null;
  },
): Promise<{ id: number; deduped: boolean }> {
  return enqueueJob(db, {
    kind: JOB_KINDS.accountErasure,
    userId: input.userId,
    dedupeKey: `${JOB_KINDS.accountErasure}:${input.userId}`,
    priority: 10,
    payload: {
      userId: input.userId,
      transfers: (input.transfers ?? []).map((transfer) => ({
        workspaceId: transfer.workspaceId,
        toUserId: transfer.toUserId,
      })),
    },
    requestId: input.requestId ?? null,
  });
}
