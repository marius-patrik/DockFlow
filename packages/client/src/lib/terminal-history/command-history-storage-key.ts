import { accountMirrorKey } from '@/lib/account-mirror-key';

/** Account-scoped: command history never crosses an account switch. */
export function commandHistoryStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey('dockflow.terminal-history')
    : accountMirrorKey('dockflow.terminal-history', userId);
}
