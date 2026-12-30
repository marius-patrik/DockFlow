import type { AccountRole } from './account-role';
import { isAccountRole } from './is-account-role';

/** Stored value → role; anything unknown is the least-privileged role. */
export function storedAccountRole(value: unknown): AccountRole {
  return isAccountRole(value) ? value : 'member';
}
