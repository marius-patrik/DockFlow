import { accountMirrorKey } from '@/lib/account-mirror-key';

export function hotExitStorageKey(path: string): string {
  return accountMirrorKey(`dockflow.hotExit.${path}`);
}
