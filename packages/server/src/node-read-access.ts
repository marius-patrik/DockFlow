import { TRPCError } from '@trpc/server';
import {
  type NodeAccess,
  type NodePermissionCache,
  resolveNodeAccess,
  type SqlExecutor,
} from './node-permissions';

/**
 * Node read gate (database.md §2): every read addressed by node id
 * resolves inherited access through `resolveNodeAccess` first — the
 * recursive ancestor walk is the permission check, so a member of
 * the node's workspace reads through folder ancestry, while a
 * cross-tenant node, a foreign or trashed ancestor, a cycle, or a
 * non-member all fail closed. Denials are indistinguishable
 * NOT_FOUND: a foreign node id leaks neither existence nor tenant.
 */

export function nodeReadAllowed(access: NodeAccess): boolean {
  return access.role !== null && !access.trashed;
}

export async function requireNodeReadAccess(
  tx: SqlExecutor,
  input: { workspaceId: string; nodeId: string; userId: string },
  cache?: NodePermissionCache,
): Promise<NodeAccess> {
  const access = await resolveNodeAccess(tx, input, cache);
  if (!nodeReadAllowed(access)) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Node not found' });
  }
  return access;
}
