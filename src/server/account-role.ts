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

export const ACCOUNT_ROLES: readonly AccountRole[] = ['owner', 'admin', 'member'];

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
  const stored = storedAccountRole(account.role);
  if (stored !== 'member') return stored;
  if (accountsOldestFirst.some((other) => storedAccountRole(other.role) === 'owner')) {
    return 'member';
  }
  const configured = configuredOwnerEmail?.trim().toLowerCase();
  if (configured) {
    return account.email.trim().toLowerCase() === configured ? 'owner' : 'member';
  }
  return accountsOldestFirst[0]?.id === account.id ? 'owner' : 'member';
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
