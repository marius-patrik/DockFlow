import { nodes } from '@dockflow/client/db/schema';
import { and, eq } from 'drizzle-orm';
import { legacyNodeId } from './legacy-node-id';
import type { Db, NodeIdentityInput } from './nodes-writer';

/** Remove the identity row for a deleted document. */
export async function removeNodeIdentity(
  db: Db,
  input: Omit<NodeIdentityInput, 'name'>,
): Promise<boolean> {
  const id = legacyNodeId(input.ownerId, input.kind, input.sourceId);
  const deleted = await db
    .delete(nodes)
    .where(and(eq(nodes.id, id), eq(nodes.ownerId, input.ownerId)))
    .returning({ id: nodes.id });
  return deleted.length > 0;
}
