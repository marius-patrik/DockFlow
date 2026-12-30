import { accountMirrorKey } from '@/lib/account-mirror-key';

/**
 * Account-scoped version rings (UX §12): one localStorage entry per
 * surface+id, keyed through the account mirror so a previous
 * account's versions never surface after a switch. Settings keep
 * their own history view; documents, diagrams and profiles share
 * this ring.
 */
export function storageKey(surface: string, id: string): string {
  return accountMirrorKey(`dockflow-versions:${surface}:${id}`);
}
