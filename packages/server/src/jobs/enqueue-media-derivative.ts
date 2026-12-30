import { enqueueJob } from './enqueue-job';
import { JOB_KINDS, type JobsExecutor } from './job-types';

/**
 * Queue one media derivative (database.md §9). Dedupe keys the
 * logical job by (node, derivative kind, recipe version, source
 * sha) so repeat requests for the same source coalesce while
 * active, a new version of the node queues its own refresh
 * instead of coalescing into the stale source's job, and a
 * completed derivative never blocks a recipe bump. The payload
 * carries the source blob sha, never bytes.
 */
export function enqueueMediaDerivative(
  db: JobsExecutor,
  input: {
    nodeId: string;
    workspaceId: string;
    userId?: string | null;
    sourceSha: string;
    derivativeKind: string;
    recipeVersion?: number;
    requestId?: string | null;
  },
): Promise<{ id: number; deduped: boolean }> {
  const recipeVersion = input.recipeVersion ?? 1;
  return enqueueJob(db, {
    kind: JOB_KINDS.mediaDerivative,
    workspaceId: input.workspaceId,
    userId: input.userId ?? null,
    dedupeKey:
      `${JOB_KINDS.mediaDerivative}:${input.nodeId}:${input.derivativeKind}:` +
      `v${recipeVersion}:${input.sourceSha.slice(0, 16)}`,
    payload: {
      nodeId: input.nodeId,
      workspaceId: input.workspaceId,
      sourceSha: input.sourceSha,
      derivativeKind: input.derivativeKind,
      recipeVersion,
    },
    requestId: input.requestId ?? null,
  });
}
