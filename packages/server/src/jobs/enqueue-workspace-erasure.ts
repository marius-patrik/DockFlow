import { enqueueJob } from './enqueue-job';
import { JOB_KINDS, type JobsExecutor } from './job-types';

/**
 * Queue a per-workspace erasure (database.md §2). The slug
 * re-type confirmation happens at enqueue (the caller refuses
 * before this runs); the payload carries ids only, never the
 * confirmation. Dedupe coalesces repeat requests into the active
 * erasure, and priority puts erasure ahead of exports/derivatives
 * for the same workspace. The handler re-checks owner role and
 * shared-workspace kind at execution; an already-erased workspace
 * completes as a no-op.
 */
export function enqueueWorkspaceErasure(
  db: JobsExecutor,
  input: { workspaceId: string; userId: string; requestId?: string | null },
): Promise<{ id: number; deduped: boolean }> {
  return enqueueJob(db, {
    kind: JOB_KINDS.workspaceErasure,
    workspaceId: input.workspaceId,
    userId: input.userId,
    dedupeKey: `${JOB_KINDS.workspaceErasure}:${input.workspaceId}`,
    priority: 10,
    payload: { workspaceId: input.workspaceId },
    requestId: input.requestId ?? null,
  });
}
