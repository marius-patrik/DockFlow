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
