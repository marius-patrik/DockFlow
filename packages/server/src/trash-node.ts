import { nodes } from '@dockflow/client/db/schema';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { nodePermissionCache } from './node-permissions';
import type { Db } from './node-trash';
import { requireOwnerNode } from './node-trash-require-owner-node';

/** Move a live node to trash. False when missing, foreign or already trashed. */
export async function trashNode(
  db: Db,
  input: { ownerId: string; nodeId: string; now?: Date },
): Promise<boolean> {
  requireOwnerNode(input.ownerId, input.nodeId);
  const now = input.now ?? new Date();
  const trashed = await db
    .update(nodes)
    .set({ deletedAt: now, updatedAt: now, version: sql`${nodes.version} + 1` })
    .where(
      and(eq(nodes.id, input.nodeId), eq(nodes.ownerId, input.ownerId), isNull(nodes.deletedAt)),
    )
    .returning({ id: nodes.id, workspaceId: nodes.workspaceId });
  // A cached pre-trash role must not keep granting reads.
  if (trashed[0]?.workspaceId) nodePermissionCache.invalidateWorkspace(trashed[0].workspaceId);
  return trashed.length > 0;
}
