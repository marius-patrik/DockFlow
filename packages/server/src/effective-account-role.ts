import type { AccountRole, RoleAccount } from './account-role';
import { storedAccountRole } from './stored-account-role';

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
