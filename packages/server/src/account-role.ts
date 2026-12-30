/**
 * Account roles (anyone programme, TODO 102): every account carries a
 * stored role — owner, admin or member — separate from the assistant
 * bridge identity. The owner administers roles and host access; admins
 * administer host access; members use the app.
 *
 * Bootstrap: until a stored owner exists, the configured owner email
 * (DOCKFLOW_OWNER_EMAIL / legacy bridge names) or the first registered
 * account acts as owner, so existing installs keep their owner. The
 * first role assignment persists an owner and the fallback stops.
 */

export type AccountRole = 'owner' | 'admin' | 'member';

export function isAccountRole(value: unknown): value is AccountRole {
  return value === 'owner' || value === 'admin' || value === 'member';
}

/** Stored value → role; anything unknown is the least-privileged role. */
export function storedAccountRole(value: unknown): AccountRole {
  return isAccountRole(value) ? value : 'member';
}

export interface RoleAccount {
  id: string;
  email: string;
  role: unknown;
}

/**
 * Effective role for one account given every account (oldest first)
 * and the configured owner email. Stored owner/admin always wins; the
 * bootstrap fallback applies only while no stored owner exists.
 */
export function effectiveAccountRole(
  account: RoleAccount,
  accountsOldestFirst: readonly RoleAccount[],
  configuredOwnerEmail: string | null,
): AccountRole {
  return effectiveAccountRoleFromFacts(account, {
    storedOwnerExists: accountsOldestFirst.some(
      (other) => storedAccountRole(other.role) === 'owner',
    ),
    oldestAccountId: accountsOldestFirst[0]?.id ?? null,
    configuredOwnerEmail,
  });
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

export function canAdministerAccounts(role: AccountRole): boolean {
  return role === 'owner' || role === 'admin';
}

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
