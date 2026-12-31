import { accountMirrorKey } from '@/lib/account-mirror-key';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { currentAccountId } from '@/lib/current-account-id';

/**
 * Read an account-scoped local mirror (§12 mirror-leak audit):
 * content mirrors belong to one account, so an account switch can
 * never surface the previous account's diagrams, decks, workbooks
 * or history. Every raw localStorage access in the client goes
 * through this trio (gate-tested, PLAN row 39); the only exceptions
 * are keys already built from an explicit account identity, the
 * pre-auth device registry. Caller-supplied storageKey props are
 * base keys for this mirror, never raw keys.
 *
 * Adoption, first signed-in account only: a pre-scoping legacy copy
 * (the bare base key) and a copy written while anonymous (the
 * `:anonymous` key, e.g. setup dismissal before sign-in) are moved
 * into the account's key and removed, so they carry across sign-in
 * exactly once and never leak into a later account. An anonymous
 * read leaves both untouched.
 */
export function readScopedMirror(baseKey: string): string | null {
  try {
    const key = accountMirrorKey(baseKey);
    const raw = localStorage.getItem(key);
    if (raw !== null) return raw;
    if (currentAccountId() !== null) {
      for (const adoptable of [baseKey, accountMirrorKey(baseKey, null)]) {
        if (adoptable === key) continue;
        const legacy = localStorage.getItem(adoptable);
        if (legacy !== null) {
          localStorage.setItem(key, legacy);
          localStorage.removeItem(adoptable);
          return legacy;
        }
      }
    }
    return null;
  } catch (error) {
    reportCaughtError(`read scoped mirror ${baseKey}`, error);
    return null;
  }
}
