import { accountMirrorKey } from '@/lib/account-epoch';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';

/**
 * Remove the current account's scoped local mirror (PLAN row 63);
 * see readScopedMirror. Only this account's key is removed — other
 * accounts' copies and the pre-scoping legacy key are untouched, so
 * clearing a preference can never delete another account's data.
 */
export function removeScopedMirror(baseKey: string): void {
  try {
    localStorage.removeItem(accountMirrorKey(baseKey));
  } catch (error) {
    reportCaughtError(`remove scoped mirror ${baseKey}`, error);
  }
}
