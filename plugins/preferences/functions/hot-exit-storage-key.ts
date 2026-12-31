import { accountMirrorKey } from '@dockflow/lib/account-epoch';

export function hotExitStorageKey(path: string): string {
  return accountMirrorKey(`dockflow.hotExit.${path}`);
}
