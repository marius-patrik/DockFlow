import { TRPCError } from '@trpc/server';
import type { NodeAccess, NodePermissionCache, SqlExecutor } from './node-permissions';
import { nodeReadAllowed } from './node-read-allowed';
import { resolveNodeAccess } from './resolve-node-access';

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
