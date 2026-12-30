import { accountEpochState } from './account-epoch';

export function isCurrentAccount(candidateEpoch: number): boolean {
  return candidateEpoch === accountEpochState.epoch;
}
