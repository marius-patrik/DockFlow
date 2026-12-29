import type { WorkspaceRole } from '@dockflow/client/db/workspace-schema';
import type { AccountRole } from './account-role';

/**
 * Ownership transfer planning (anyone programme, TODO row 45).
 * Transfer is explicit and atomic: the current owner promotes another
 * account/member, the previous owner becomes admin in the same
 * transaction, and exactly one owner exists afterwards. Invites never
 * grant owner; first registration grants no standing privilege beyond
 * bootstrap. Pure planners — the routers execute them in one
 * transaction (`admin.transferOwnership`, `workspaces.transferOwnership`).
 */

export interface AccountTransferPlan {
  fromUserId: string;
  toUserId: string;
  /** Role the previous owner holds after the transfer. */
  previousOwnerRole: 'admin';
}

export function planAccountOwnershipTransfer(input: {
  actorId: string;
  actorRole: AccountRole;
  targetId: string;
  targetExists: boolean;
}): AccountTransferPlan {
  if (input.actorRole !== 'owner') {
    throw new Error('Only the owner can transfer ownership');
  }
  if (!input.targetExists) throw new Error('Target account not found');
  if (input.actorId === input.targetId) {
    throw new Error('Ownership already belongs to this account');
  }
  return { fromUserId: input.actorId, toUserId: input.targetId, previousOwnerRole: 'admin' };
}

export interface WorkspaceTransferPlan {
  workspaceId: string;
  fromUserId: string;
  toUserId: string;
  previousOwnerRole: 'admin';
}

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
