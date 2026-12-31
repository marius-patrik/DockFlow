import type { nodes } from './db/schema';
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
    // Omit when unknown: DEFAULT NULL + stamp trigger resolve the
    // owner's personal workspace (workspace_id is NOT NULL, row 21).
    ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
    version: 1,
    deletedAt: null,
  };
}
