/**
 * Account identity for async work (.agents/notes/plans/async-ownership.md).
 *
 * The epoch increments exactly when the signed-in user id changes
 * (sign-in, sign-out, account switch). Async completions capture the
 * epoch when they start and apply their result only while it is still
 * current, so a slow response from the previous account can never
 * write into the next account's mirrors, settings, or vault.
 */

import { getActiveRemoteServerId } from '@/lib/remote-servers/get-active-remote-server-id';
import { serverMirrorKey } from '@/lib/remote-servers/server-mirror-key';

let accountId: string | null = null;
let accountServerId: string | null = null;
let epoch = 0;

/** Record the signed-in user; returns the (possibly new) epoch. */
export function setCurrentAccount(userId: string | null): number {
  // The same userId on another server is another account: identity
  // is serverId+userId, so a server switch bumps the epoch even
  // when the signed-in id happens to match.
  const serverId = getActiveRemoteServerId();
  if (userId !== accountId || serverId !== accountServerId) {
    accountId = userId;
    accountServerId = serverId;
    epoch += 1;
  }
  return epoch;
}

export function currentAccountEpoch(): number {
  return epoch;
}

export function currentAccountId(): string | null {
  return accountId;
}

export function isCurrentAccount(candidateEpoch: number): boolean {
  return candidateEpoch === epoch;
}

/** localStorage mirror key owned by one account (or the anonymous copy). */
export function accountMirrorKey(baseKey: string, userId: string | null = accountId): string {
  return serverMirrorKey(baseKey, userId);
}
