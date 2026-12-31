import { eq } from 'drizzle-orm';
import { BlobUploadError, type Db } from './blob-upload';
import { nodes } from './db/schema';

/** Existing-node ownership/workspace gate; returns the node name. */
export async function assertUploadNode(
  db: Db,
  input: { userId: string; workspaceId: string; nodeId: string },
): Promise<string> {
  const [node] = await db
    .select({
      id: nodes.id,
      ownerId: nodes.ownerId,
      name: nodes.name,
      workspaceId: nodes.workspaceId,
    })
    .from(nodes)
    .where(eq(nodes.id, input.nodeId))
    .limit(1);
  if (!node) throw new BlobUploadError('NOT_FOUND', `Node ${input.nodeId} not found`);
  if (node.ownerId !== input.userId) {
    throw new BlobUploadError('FORBIDDEN', 'Node belongs to another account');
  }
  if (node.workspaceId !== null && node.workspaceId !== input.workspaceId) {
    // Versioning a node into a different tenant would stamp
    // file_versions across the workspace boundary.
    throw new BlobUploadError('FORBIDDEN', 'Node belongs to another workspace');
  }
  return node.name;
}
