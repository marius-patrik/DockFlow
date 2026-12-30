import type { AccountRole } from './account-role';

/**
 * Role-change guard: only the owner changes roles, and the last owner
 * keeps ownership until they transfer it by promoting another account
 * (which demotes the previous owner to admin in the same change).
 */
export function roleChangeAllowed(input: {
  actorRole: AccountRole;
  actorId: string;
  targetId: string;
  nextRole: AccountRole;
}): boolean {
  if (input.actorRole !== 'owner') return false;
  if (input.actorId === input.targetId && input.nextRole !== 'owner') return false;
  return true;
}
