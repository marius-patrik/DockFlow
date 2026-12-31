import { accountMirrorKey } from '@/lib/account-mirror-key';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { currentAccountId } from '@/lib/current-account-id';

/**
 * Write an account-scoped local mirror; see readScopedMirror. A
 * signed-in write retires the pre-scoping legacy copy so a later
 * account can never adopt stale values the current account replaced.
 */
export function writeScopedMirror(baseKey: string, value: string): void {
  try {
    localStorage.setItem(accountMirrorKey(baseKey), value);
    if (currentAccountId() !== null) localStorage.removeItem(baseKey);
  } catch (error) {
    // Mirror is best-effort; the server copy stays authoritative,
    // but a quota/denied write stays visible (row 65 triage).
    reportCaughtError(`write scoped mirror ${baseKey}`, error);
  }
}
