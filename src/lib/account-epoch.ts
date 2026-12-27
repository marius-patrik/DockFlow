/**
 * Account identity for async work (docs/plans/async-ownership.md).
 *
 * The epoch increments exactly when the signed-in user id changes
 * (sign-in, sign-out, account switch). Async completions capture the
 * epoch when they start and apply their result only while it is still
 * current, so a slow response from the previous account can never
 * write into the next account's mirrors, settings, or vault.
 */

let accountId: string | null = null;
let epoch = 0;

/** Record the signed-in user; returns the (possibly new) epoch. */
export function setCurrentAccount(userId: string | null): number {
  if (userId !== accountId) {
    accountId = userId;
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
  return `${baseKey}:${userId ?? 'anonymous'}`;
}
