import type { AccountRole } from './account-role';
import type { AccountTransferPlan } from './ownership-transfer';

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
