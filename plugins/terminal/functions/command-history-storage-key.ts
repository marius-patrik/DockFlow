import { accountMirrorKey } from '@dockflow/lib/account-epoch';

/** Account-scoped: command history never crosses an account switch. */
export function commandHistoryStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey('dockflow.terminal-history')
    : accountMirrorKey('dockflow.terminal-history', userId);
}
