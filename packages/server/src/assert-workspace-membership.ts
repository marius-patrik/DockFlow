import { and, eq } from 'drizzle-orm';
import { BlobUploadError, type Db } from './blob-upload';
import { workspaceMembers } from './db/schema';

export async function assertWorkspaceMembership(
  db: Db,
  input: { userId: string; workspaceId: string },
): Promise<void> {
  const [membership] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, input.workspaceId),
        eq(workspaceMembers.userId, input.userId),
      ),
    )
    .limit(1);
  if (!membership) {
    throw new BlobUploadError('FORBIDDEN', 'Workspace membership required to upload blobs');
  }
}
