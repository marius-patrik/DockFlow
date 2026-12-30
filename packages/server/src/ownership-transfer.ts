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
