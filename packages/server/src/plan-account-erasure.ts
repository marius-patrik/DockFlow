import type {
  AccountErasurePlan,
  AccountErasureRefusal,
  AccountErasureTransfer,
  AccountErasureWorkspace,
} from './account-erasure';

export function planAccountErasure(input: {
  userId: string;
  email: string;
  confirmEmail: string;
  /** Effective account role (bootstrap fallback resolved by caller). */
  effectiveRole: string;
  otherAccountCount: number;
  workspaces: readonly AccountErasureWorkspace[];
  transfers?: readonly AccountErasureTransfer[];
}): { plan: AccountErasurePlan } | { refusals: AccountErasureRefusal[] } {
  const refusals: AccountErasureRefusal[] = [];
  if (input.confirmEmail.trim().toLowerCase() !== input.email.trim().toLowerCase()) {
    refusals.push({ code: 'email-mismatch' });
  }
  if (input.effectiveRole === 'owner' && input.otherAccountCount > 0) {
    refusals.push({ code: 'install-owner' });
  }
  const byId = new Map(input.workspaces.map((workspace) => [workspace.id, workspace]));
  const transfers = new Map<string, string>();
  for (const transfer of input.transfers ?? []) {
    const workspace = byId.get(transfer.workspaceId);
    if (!workspace || workspace.ownerId !== input.userId || workspace.kind === 'personal') {
      refusals.push({ code: 'transfer-unknown-workspace', workspaceId: transfer.workspaceId });
      continue;
    }
    if (transfer.toUserId === input.userId || !workspace.memberIds.includes(transfer.toUserId)) {
      refusals.push({
        code: 'transfer-target-not-member',
        workspaceId: workspace.id,
        slug: workspace.slug,
      });
      continue;
    }
    transfers.set(workspace.id, transfer.toUserId);
  }
  const plan: AccountErasurePlan = { eraseWorkspaceIds: [], transfers: [], leaveWorkspaceIds: [] };
  for (const workspace of input.workspaces) {
    const others = workspace.memberIds.filter((memberId) => memberId !== input.userId);
    if (workspace.ownerId !== input.userId) {
      plan.leaveWorkspaceIds.push(workspace.id);
      continue;
    }
    if (others.length === 0) {
      plan.eraseWorkspaceIds.push(workspace.id);
      continue;
    }
    const toUserId = transfers.get(workspace.id);
    if (!toUserId) {
      refusals.push({
        code: 'shared-workspace-owner',
        workspaceId: workspace.id,
        slug: workspace.slug,
      });
      continue;
    }
    plan.transfers.push({ workspaceId: workspace.id, toUserId });
  }
  return refusals.length > 0 ? { refusals } : { plan };
}
