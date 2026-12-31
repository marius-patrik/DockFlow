import type { AccountRole } from './account-role';

export function isAccountRole(value: unknown): value is AccountRole {
  return value === 'owner' || value === 'admin' || value === 'member';
}
