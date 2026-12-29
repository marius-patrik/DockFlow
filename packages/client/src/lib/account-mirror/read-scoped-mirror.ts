import { accountMirrorKey } from '@/lib/account-epoch';

/**
 * Read an account-scoped local mirror (§12 mirror-leak audit):
 * content mirrors belong to one account, so an account switch can
 * never surface the previous account's diagrams, decks, workbooks
 * or history. A pre-scoping legacy copy is adopted once into the
 * current account's key and removed, matching settings migration.
 */
export function readScopedMirror(baseKey: string): string | null {
  try {
    const key = accountMirrorKey(baseKey);
    const raw = localStorage.getItem(key);
    if (raw !== null) return raw;
    if (key !== baseKey) {
      const legacy = localStorage.getItem(baseKey);
      if (legacy !== null) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(baseKey);
        return legacy;
      }
    }
    return null;
  } catch {
    return null;
  }
}
