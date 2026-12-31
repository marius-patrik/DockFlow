import type { FeatureTipState } from './feature-tip';

/** Opt out of the rotation entirely. */
export function optOutFeatureTips(state: FeatureTipState): FeatureTipState {
  return state.optedOut ? state : { ...state, optedOut: true };
}
