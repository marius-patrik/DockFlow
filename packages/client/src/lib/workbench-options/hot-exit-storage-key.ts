import { accountMirrorKey } from '@/lib/account-epoch';

export function hotExitStorageKey(path: string): string {
  return accountMirrorKey(`dockflow.hotExit.${path}`);
}
