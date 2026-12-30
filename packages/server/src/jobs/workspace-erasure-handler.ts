import { eraseWorkspaceData } from '../erase-workspace-data';
import { nodePermissionCache } from '../node-permissions';
import { workspaceErasureRefusal } from '../workspace-erasure-refusal';
import { setRlsUserId } from '../workspace-rls';
import { writeAuditAndOutbox } from '../write-audit-and-outbox';
import { jobPayloadUuid, jobRequestingUserId } from './job-payload';
import { JOB_KINDS, type JobHandler } from './job-types';
import { loadJobWorkspace } from './load-job-workspace';

/**
 * Async per-workspace erasure (database.md §2): the hard-delete
 * pipeline of the synchronous `workspaces.erase`, run by the
 * worker for large workspaces. The slug re-type confirmation was
 * given at enqueue; execution re-checks the parts that can change
 * while queued — requesting user still owner, workspace still
 * shared (personal workspaces are account erasure) — through the
 * same `workspaceErasureRefusal` guard, with the slug check
 * satisfied by construction. A refusal throws and dead-letters
 * visibly instead of erasing under changed ownership. An
 * already-erased (or soft-deleted) workspace completes as a
 * no-op: the goal state already holds, which is what makes
 * at-least-once delivery safe here. The audit trail survives
 * set-null, keyed by entity id, exactly like the synchronous path.
 */
export const workspaceErasureHandler: JobHandler = {
  kind: JOB_KINDS.workspaceErasure,
  handle: async (job, context) => {
    const workspaceId = jobPayloadUuid(job, 'workspaceId', job.workspaceId);
    const userId = jobRequestingUserId(job);
    const erased = await context.db.transaction(async (tx) => {
      await setRlsUserId(tx, userId);
      const workspace = await loadJobWorkspace(tx, workspaceId, userId);
      if (!workspace || workspace.deletedAt) return null;
      const refusal = workspaceErasureRefusal({
        role: workspace.role,
        kind: workspace.kind,
        slug: workspace.slug,
        confirmSlug: workspace.slug,
      });
      if (refusal) {
        throw new Error(`workspace erasure job ${job.id} refused at execution: ${refusal}`);
      }
      const result = await eraseWorkspaceData(tx, workspaceId);
      await writeAuditAndOutbox(tx, {
        userId,
        actorType: 'system',
        actorId: `job:${job.id}`,
        action: 'workspace.erased',
        entityType: 'workspace',
        entityId: workspaceId,
        metadata: { jobId: job.id, slug: workspace.slug, rowCounts: result.rowCounts },
        requestId: job.requestId,
        topic: 'workspace.member.changed',
        payload: { workspaceId, change: 'erased', jobId: job.id },
      });
      return result;
    });
    if (erased) nodePermissionCache.invalidateWorkspace(workspaceId);
  },
};
