import type { AccountRole } from './account-role';

export function canAdministerAccounts(role: AccountRole): boolean {
  return role === 'owner' || role === 'admin';
}
