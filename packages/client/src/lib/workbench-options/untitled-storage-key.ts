import { accountMirrorKey } from '@/lib/account-mirror-key';

/** Account-scoped untitled-buffer key (UX §12 session safety). */
export function untitledStorageKey(): string {
  return accountMirrorKey('dockflow-untitled');
}
