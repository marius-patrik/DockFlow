import { accountMirrorKey } from '@/lib/account-mirror-key';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { currentAccountId } from '@/lib/current-account-id';

/**
 * Remove the current account's scoped local mirror; see
 * readScopedMirror. Only this account's key is removed — other
 * accounts' copies are untouched, so clearing a preference can
 * never delete another account's data. A signed-in removal also
 * retires the pre-scoping legacy copy, which would otherwise be
 * re-adopted on the next read.
 */
export function removeScopedMirror(baseKey: string): void {
  try {
    localStorage.removeItem(accountMirrorKey(baseKey));
    if (currentAccountId() !== null) localStorage.removeItem(baseKey);
  } catch (error) {
    reportCaughtError(`remove scoped mirror ${baseKey}`, error);
  }
}
