import type { WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import type { WorkspaceTransferPlan } from './ownership-transfer';

export function planWorkspaceOwnershipTransfer(input: {
  workspaceId: string;
  actorId: string;
  actorRole: WorkspaceRole | null;
  targetId: string;
  targetRole: WorkspaceRole | null;
  slugTakenByTarget: boolean;
}): WorkspaceTransferPlan {
  if (input.actorRole !== 'owner') {
    throw new Error('Only the workspace owner can transfer ownership');
  }
  if (input.actorId === input.targetId) {
    throw new Error('Ownership already belongs to this account');
  }
  if (!input.targetRole) {
    throw new Error('Ownership can only transfer to an existing workspace member');
  }
  if (input.slugTakenByTarget) {
    throw new Error('The target account already owns a workspace with this slug');
  }
  return {
    workspaceId: input.workspaceId,
    fromUserId: input.actorId,
    toUserId: input.targetId,
    previousOwnerRole: 'admin',
  };
}
