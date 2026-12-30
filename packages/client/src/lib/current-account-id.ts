import { accountEpochState } from './account-epoch';

export function currentAccountId(): string | null {
  return accountEpochState.accountId;
}
