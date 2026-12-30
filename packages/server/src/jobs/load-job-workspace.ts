import { workspaceMembers, workspaces } from '@dockflow/client/db/workspace-schema';
import { and, eq } from 'drizzle-orm';
import type { AuditOutboxTx } from '../audit-outbox';

export interface JobWorkspace {
  id: string;
  slug: string;
  kind: string;
  deletedAt: Date | null;
  /** The requesting user's current role, re-read at execution time. */
  role: string | null;
}

/**
 * Load a workspace and the requesting user's current membership
 * role inside the handler transaction. Handlers re-check
 * authorization at execution time — enqueue-time approval does not
 * survive a membership change while the job sat in the queue.
 * Null means the workspace is gone (erased): the handler's
 * idempotent no-op case.
 */
export async function loadJobWorkspace(
  tx: AuditOutboxTx,
  workspaceId: string,
  userId: string,
): Promise<JobWorkspace | null> {
  const [workspace] = await tx
    .select({
      id: workspaces.id,
      slug: workspaces.slug,
      kind: workspaces.kind,
      deletedAt: workspaces.deletedAt,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!workspace) return null;
  const [membership] = await tx
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .limit(1);
  return { ...workspace, role: membership?.role ?? null };
}
