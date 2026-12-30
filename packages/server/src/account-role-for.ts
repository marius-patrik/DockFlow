import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { accountsOldestFirst } from './accounts-oldest-first';
import { configuredOwnerEmail } from './configured-owner-email';
import { effectiveAccountRole } from './effective-account-role';

/** Effective account role: stored role, bootstrap fallback until an owner is stored. */
export async function accountRoleFor(candidate: { id: string; email: string }) {
  try {
    const accounts = await accountsOldestFirst();
    const self = accounts.find((account) => account.id === candidate.id) ?? {
      ...candidate,
      role: 'member',
    };
    return effectiveAccountRole(self, accounts, configuredOwnerEmail());
  } catch (error) {
    ignoreCaughtError(
      'self in assistant',
      error,
      'optional status query; the fallback reports unknown',
    );
    return 'member' as const;
  }
}
