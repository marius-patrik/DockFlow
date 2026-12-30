import { REMOTE_SERVER_REGISTRY_KEY } from '@dockflow/plugin-remote/functions/remote-servers/remote-server-store';
import { accountMirrorKey } from '../account-mirror-key';
import { currentAccountId } from '../current-account-id';

/**
 * A backup export carries the current account's local entries plus
 * the device-level remote-server registry (PLAN row 39): another
 * account's scoped mirrors on a shared browser never enter the file,
 * so restoring it cannot surface them. Scoped keys end with the
 * account mirror suffix (`:<serverId>:<userId>` or `:<userId>`; the
 * KiCad clipboard slot uses `-<userId>`).
 */
export function isCurrentAccountBackupKey(key: string): boolean {
  if (key === REMOTE_SERVER_REGISTRY_KEY) return true;
  const suffix = accountMirrorKey('');
  if (key.endsWith(suffix)) return true;
  const userId = currentAccountId();
  return userId !== null && key.endsWith(`-${userId}`);
}
