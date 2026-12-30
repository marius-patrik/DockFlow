import { accountMirrorKey } from '@dockflow/lib/account-epoch';

/**
 * Account-scoped: terminal output never crosses an account switch.
 * Pass the owning user id when persisting during teardown, where the
 * current account may already be the next one.
 */
export function scrollbackStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey('dockflow.terminal-scrollback')
    : accountMirrorKey('dockflow.terminal-scrollback', userId);
}
