import { accountMirrorKey, currentAccountId } from '@/lib/account-epoch';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';

/**
 * Read an account-scoped local mirror (§12 mirror-leak audit):
 * content mirrors belong to one account, so an account switch can
 * never surface the previous account's diagrams, decks, workbooks
 * or history. A pre-scoping legacy copy is adopted once into the
 * first signed-in account's key and removed, matching settings
 * migration; an anonymous read leaves the legacy copy untouched so
 * it cannot be claimed by (or leak into) the anonymous namespace
 * before the owning account signs in.
 */
export function readScopedMirror(baseKey: string): string | null {
  try {
    const key = accountMirrorKey(baseKey);
    const raw = localStorage.getItem(key);
    if (raw !== null) return raw;
    if (key !== baseKey && currentAccountId() !== null) {
      const legacy = localStorage.getItem(baseKey);
      if (legacy !== null) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(baseKey);
        return legacy;
      }
    }
    return null;
  } catch (error) {
    reportCaughtError(`read scoped mirror ${baseKey}`, error);
    return null;
  }
}
