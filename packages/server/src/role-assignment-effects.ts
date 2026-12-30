import type { AccountRole, RoleAssignmentEffects } from './account-role';
import { storedAccountRole } from './stored-account-role';

/** Effects of an allowed role assignment (see roleChangeAllowed). */
export function roleAssignmentEffects(input: {
  actorId: string;
  actorStoredRole: unknown;
  targetId: string;
  nextRole: AccountRole;
}): RoleAssignmentEffects {
  const actorStored = storedAccountRole(input.actorStoredRole);
  const handingOver = input.nextRole === 'owner' && input.actorId !== input.targetId;
  return {
    targetRole: input.nextRole,
    demoteOtherOwners: input.nextRole === 'owner',
    persistActorAs:
      actorStored !== 'member' || input.actorId === input.targetId
        ? null
        : handingOver
          ? 'admin'
          : 'owner',
  };
}
