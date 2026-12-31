import type { AccountRole, RoleAccount } from './account-role';
import { effectiveAccountRoleFromFacts } from './effective-account-role-from-facts';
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
  return effectiveAccountRoleFromFacts(account, {
    storedOwnerExists: accountsOldestFirst.some(
      (other) => storedAccountRole(other.role) === 'owner',
    ),
    oldestAccountId: accountsOldestFirst[0]?.id ?? null,
    configuredOwnerEmail,
  });
}
