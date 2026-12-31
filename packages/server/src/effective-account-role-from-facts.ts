import type { AccountRole, RoleAccount } from './account-role';
import { storedAccountRole } from './stored-account-role';

/**
 * Effective role from the two aggregate facts it actually needs —
 * whether a stored owner exists and which account is oldest — so
 * paged account lists resolve roles without loading every account
 * (database.md §22 keyset pagination). Stored owner/admin always
 * wins; the bootstrap fallback applies only while no stored owner
 * exists.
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
