import { enqueueJob } from './enqueue-job';
import { JOB_KINDS, type JobsExecutor } from './job-types';

/**
 * Queue a per-workspace export (database.md §2). Dedupe coalesces
 * concurrent export requests for one workspace into the active
 * job — a second requester joins the same artefact instead of
 * starting a twin dump. Callable inside the caller's transaction
 * so the job and its audit row commit together. Authorization
 * (owner role) is checked by the caller at enqueue and re-checked
 * by the handler at execution.
 */
export function enqueueWorkspaceExport(
  db: JobsExecutor,
  input: {
    workspaceId: string;
    userId: string;
    rowCapPerTable?: number | undefined;
    requestId?: string | null;
  },
): Promise<{ id: number; deduped: boolean }> {
  return enqueueJob(db, {
    kind: JOB_KINDS.workspaceExport,
    workspaceId: input.workspaceId,
    userId: input.userId,
    dedupeKey: `${JOB_KINDS.workspaceExport}:${input.workspaceId}`,
    payload: {
      workspaceId: input.workspaceId,
      ...(input.rowCapPerTable === undefined ? {} : { rowCapPerTable: input.rowCapPerTable }),
    },
    requestId: input.requestId ?? null,
  });
}
