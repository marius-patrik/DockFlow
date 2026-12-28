import { accountMirrorKey } from '@/lib/account-epoch';

/** Account-scoped: an account switch never steps into another layout. */
export function layoutHistoryStorageKey(): string {
  return accountMirrorKey('dockflow.layout-history');
}
