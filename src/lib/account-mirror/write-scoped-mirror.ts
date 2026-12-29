import { accountMirrorKey } from '@/lib/account-epoch';

/** Write an account-scoped local mirror; see readScopedMirror. */
export function writeScopedMirror(baseKey: string, value: string): void {
  try {
    localStorage.setItem(accountMirrorKey(baseKey), value);
  } catch {
    // Mirror is best-effort; the server copy stays authoritative.
  }
}
