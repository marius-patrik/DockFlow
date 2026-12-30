import { getDb } from '@dockflow/client/db/index';
import {
  type WorkspaceRole,
  workspaceMembers,
  workspaces,
} from '@dockflow/client/db/workspace-schema';
import { and, eq, isNull } from 'drizzle-orm';
import { setRlsUserId } from '../workspace-rls';

/**
 * The owner's live membership role in a workspace (database.md §22
 * membership death), read fresh from Postgres on every bound-token
 * call — never cached, so removal or role loss denies immediately.
 * Runs in a transaction with the RLS principal set, matching the
 * workspace policies; a deleted workspace reads as no membership.
 * Throws when no database is configured so callers fail closed.
 */
export async function liveWorkspaceRole(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceRole | null> {
  const db = getDb();
  if (!db) throw new Error('DATABASE_URL is not configured; membership cannot be verified');
  return db.transaction(async (tx) => {
    await setRlsUserId(tx, userId);
    const [row] = await tx
      .select({ role: workspaceMembers.role })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId),
          isNull(workspaces.deletedAt),
        ),
      )
      .limit(1);
    return (row?.role as WorkspaceRole | undefined) ?? null;
  });
}
