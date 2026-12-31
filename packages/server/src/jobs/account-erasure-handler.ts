import { rm } from 'node:fs/promises';
import type { AccountErasureTransfer } from '../account-erasure';
import { eraseAccountData } from '../erase-account-data';
import { loadAccountErasureContext } from '../load-account-erasure-context';
import { nodePermissionCache } from '../node-permissions';
import { planAccountErasure } from '../plan-account-erasure';
import { userWorkspaceRoot } from '../user-workspace-root';
import { setRlsUserId } from '../workspace-rls';
import { writeAuditAndOutbox } from '../write-audit-and-outbox';
import { jobPayloadString } from './job-payload';
import { type ClaimedJob, JOB_KINDS, type JobHandler } from './job-types';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Fail-closed transfer list from the payload: ids only, bounded like
 * the procedure input. A malformed entry is a producer bug — throwing
 * retries and dead-letters visibly instead of erasing under a plan
 * nobody confirmed.
 */
function jobPayloadTransfers(job: ClaimedJob): AccountErasureTransfer[] {
  const raw = job.payload.transfers;
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 100) {
    throw new Error(
      `job ${job.id} (${job.kind}): payload.transfers must be an array of at most 100`,
    );
  }
  return raw.map((entry, index) => {
    const transfer = entry as { workspaceId?: unknown; toUserId?: unknown } | null;
    if (
      !transfer ||
      typeof transfer !== 'object' ||
      typeof transfer.workspaceId !== 'string' ||
      !UUID_RE.test(transfer.workspaceId) ||
      typeof transfer.toUserId !== 'string' ||
      !transfer.toUserId.trim() ||
      transfer.toUserId.length > 200
    ) {
      throw new Error(
        `job ${job.id} (${job.kind}): payload.transfers[${index}] must carry a workspace uuid and a target user id`,
      );
    }
    return { workspaceId: transfer.workspaceId, toUserId: transfer.toUserId.trim() };
  });
}

/**
 * Async account erasure (database.md §2): the hard-delete pipeline
 * of the synchronous `admin.eraseMyAccount`, run by the worker for
 * large accounts. The email re-type confirmation and the transfer
 * choices were given at enqueue; execution re-plans against current
 * facts through the same `planAccountErasure` — install owner (the
 * account may have been promoted while queued) and shared-workspace
 * ownership (a sole-member workspace may have gained neighbours, a
 * transfer target may have left) are re-checked, with the email
 * check satisfied by construction. A refusal throws and
 * dead-letters visibly instead of erasing under changed ownership.
 * An already-erased account completes as a no-op once its
 * filesystem root is gone, which is what makes at-least-once
 * delivery safe here (the job row's `user_id` set-nulls on erasure,
 * so the payload id is the surviving handle). The audit trail
 * survives set-null, keyed by entity id with no user FK and no
 * email, exactly like the synchronous path.
 */
export const accountErasureHandler: JobHandler = {
  kind: JOB_KINDS.accountErasure,
  handle: async (job, context) => {
    const userId = jobPayloadString(job, 'userId');
    if (job.userId !== null && job.userId !== userId) {
      throw new Error(
        `job ${job.id} (${job.kind}): payload.userId does not match the requesting user`,
      );
    }
    const transfers = jobPayloadTransfers(job);
    const erased = await context.db.transaction(async (tx) => {
      await setRlsUserId(tx, userId);
      const erasureContext = await loadAccountErasureContext(tx, userId);
      if (!erasureContext) return null;
      const planned = planAccountErasure({
        userId,
        email: erasureContext.email,
        confirmEmail: erasureContext.email,
        effectiveRole: erasureContext.effectiveRole,
        otherAccountCount: erasureContext.otherAccountCount,
        workspaces: erasureContext.workspaces,
        transfers,
      });
      if ('refusals' in planned) {
        throw new Error(
          `account erasure job ${job.id} refused at execution: ${planned.refusals
            .map((refusal) =>
              'slug' in refusal ? `${refusal.code} (${refusal.slug})` : refusal.code,
            )
            .join(', ')}`,
        );
      }
      const result = await eraseAccountData(tx, {
        userId,
        email: erasureContext.email,
        plan: planned.plan,
      });
      // Trail after the delete, keyed by entity id with no user FK
      // and no email: the audit row survives the erasure it
      // describes without retaining the erased identity.
      await writeAuditAndOutbox(tx, {
        actorType: 'system',
        actorId: `job:${job.id}`,
        action: 'account.erased',
        entityType: 'user',
        entityId: userId,
        metadata: {
          jobId: job.id,
          erasedWorkspaces: result.erasedWorkspaceIds.length,
          transferredWorkspaces: result.transferredWorkspaceIds.length,
          leftWorkspaces: result.leftWorkspaceIds.length,
          reparentedNeighbourNodes: result.reparentedNeighbourNodes,
          counts: result.counts,
        },
        requestId: job.requestId,
        topic: 'account.erased',
        payload: { userId, jobId: job.id },
      });
      return result;
    });
    if (erased) {
      for (const workspaceId of [
        ...erased.erasedWorkspaceIds,
        ...erased.transferredWorkspaceIds,
        ...erased.leftWorkspaceIds,
      ]) {
        nodePermissionCache.invalidateWorkspace(workspaceId);
      }
    }
    // Per-account filesystem root goes after the DB commit, on the
    // no-op path too (a previous attempt may have committed the
    // erasure and died before removing files). A failure throws so
    // the retry re-attempts removal and finally dead-letters
    // visibly — never a silent leftover tree.
    await rm(userWorkspaceRoot(userId).root, { recursive: true, force: true });
  },
};
