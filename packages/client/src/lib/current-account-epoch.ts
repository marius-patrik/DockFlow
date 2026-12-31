import { accountEpochState } from './account-epoch';

export function currentAccountEpoch(): number {
  return accountEpochState.epoch;
}
