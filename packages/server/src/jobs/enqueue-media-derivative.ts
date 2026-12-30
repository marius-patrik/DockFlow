import { enqueueJob } from './enqueue-job';
import { JOB_KINDS, type JobsExecutor } from './job-types';

/**
 * Queue one media derivative (database.md §9). Dedupe keys the
 * logical job by (node, derivative kind, recipe version) — the
 * `media_derivatives` unique — so repeat requests coalesce while
 * active and a completed derivative never blocks a recipe bump.
 * The payload carries the source blob sha, never bytes.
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
      `${JOB_KINDS.mediaDerivative}:${input.nodeId}:` + `${input.derivativeKind}:v${recipeVersion}`,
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
