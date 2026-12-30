import { storedAccountRole } from '@dockflow/server/stored-account-role';

export { effectiveAccountRoleFromFacts } from './effective-account-role-from-facts';

export type AccountRole = 'owner' | 'admin' | 'member';

export interface RoleAccount {
  id: string;
  email: string;
  role: unknown;
}

export interface RoleAssignmentEffects {
  /** Role stored on the target account. */
  targetRole: AccountRole;
  /** Other stored owners become admin (single-owner invariant). */
  demoteOtherOwners: boolean;
  /**
   * Role to persist on the actor, or null to leave it: a bootstrap
   * owner (effective owner, stored member) is persisted on their
   * first assignment — as admin when they hand ownership over, as
   * owner otherwise — so the bootstrap fallback stops and exactly
   * one stored owner exists from then on.
   */
  persistActorAs: AccountRole | null;
}

/**
 * The same effective role from the two aggregate facts it actually
 * needs — whether a stored owner exists and which account is
 * oldest — so paged account lists resolve roles without loading
 * every account (database.md §22 keyset pagination).
 */
export function effectiveAccountRoleFromFacts(
  account: RoleAccount,
  facts: {
    storedOwnerExists: boolean;
    oldestAccountId: string | null;
    configuredOwnerEmail: string | null;
  },
): AccountRole {
  const stored = storedAccountRole(account.role);
  if (stored !== 'member') return stored;
  if (facts.storedOwnerExists) return 'member';
  const configured = facts.configuredOwnerEmail?.trim().toLowerCase();
  if (configured) {
    return account.email.trim().toLowerCase() === configured ? 'owner' : 'member';
  }
  return facts.oldestAccountId === account.id ? 'owner' : 'member';
}
