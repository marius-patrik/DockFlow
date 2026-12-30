import type { AccountRole } from './account-role';
import type { WorkspaceRole } from './db/workspace-schema';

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

export interface WorkspaceTransferPlan {
  workspaceId: string;
  fromUserId: string;
  toUserId: string;
  previousOwnerRole: 'admin';
}
