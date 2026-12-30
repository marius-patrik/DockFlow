import { TRPCError } from '@trpc/server';
import {
  type NodeAccess,
  type NodePermissionCache,
  resolveNodeAccess,
  type SqlExecutor,
} from './node-permissions';
import { nodeReadAllowed } from './node-read-allowed';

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
