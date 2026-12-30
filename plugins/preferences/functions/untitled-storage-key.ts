import { accountMirrorKey } from '@dockflow/lib/account-epoch';

/** Account-scoped untitled-buffer key (UX §12 session safety). */
export function untitledStorageKey(): string {
  return accountMirrorKey('dockflow-untitled');
}
