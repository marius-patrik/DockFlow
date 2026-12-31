import { serverMirrorKey } from '@dockflow/plugin-remote/functions/remote-servers/server-mirror-key';
import { accountEpochState } from './account-epoch';

/** localStorage mirror key owned by one account (or the anonymous copy). */
export function accountMirrorKey(
  baseKey: string,
  userId: string | null = accountEpochState.accountId,
): string {
  return serverMirrorKey(baseKey, userId);
}
