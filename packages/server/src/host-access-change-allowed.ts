import type { AccountRole } from './account-role';

/**
 * Host-access guard: owners administer anyone's host access; admins
 * administer members' and other admins' — never the owner's (an
 * admin must not lock the owner out of their own machine) and never
 * their own (host access is granted explicitly by someone else, so
 * an admin cannot self-grant). Members administer nobody.
 */
export function hostAccessChangeAllowed(input: {
  actorRole: AccountRole;
  actorId: string;
  targetId: string;
  targetRole: AccountRole;
}): boolean {
  if (input.actorRole === 'owner') return true;
  if (input.actorRole !== 'admin') return false;
  if (input.actorId === input.targetId) return false;
  return input.targetRole !== 'owner';
}
