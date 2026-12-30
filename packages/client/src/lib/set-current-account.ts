import { getActiveRemoteServerId } from '@dockflow/plugin-remote/functions/remote-servers/get-active-remote-server-id';
import { accountEpochState } from './account-epoch';

let accountServerId: string | null = null;

/** Record the signed-in user; returns the (possibly new) epoch. */
export function setCurrentAccount(userId: string | null): number {
  // The same userId on another server is another account: identity
  // is serverId+userId, so a server switch bumps the epoch even
  // when the signed-in id happens to match.
  const serverId = getActiveRemoteServerId();
  if (userId !== accountEpochState.accountId || serverId !== accountServerId) {
    accountEpochState.accountId = userId;
    accountServerId = serverId;
    accountEpochState.epoch += 1;
  }
  return accountEpochState.epoch;
}
