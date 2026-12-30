import type { nodes } from '@dockflow/client/db/schema';
import { legacyNodeId } from './legacy-node-id';
import type { NodeIdentityInput } from './nodes-writer';

/** Pure planning: writer input → the exact node row the upsert writes. */
export function planNodeIdentity(input: NodeIdentityInput): typeof nodes.$inferInsert {
  return {
    id: legacyNodeId(input.ownerId, input.kind, input.sourceId),
    ownerId: input.ownerId,
    parentId: null,
    kind: input.kind,
    name: input.name,
    workspaceId: input.workspaceId ?? null,
    version: 1,
    deletedAt: null,
  };
}
