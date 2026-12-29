import type { FeatureTipState } from './feature-tip';

/** Record that `tipId` is today's tip (persisted by the caller). */
export function markFeatureTipShown(
  state: FeatureTipState,
  tipId: string,
  today: string,
): FeatureTipState {
  if (state.lastShownDay === today && state.lastShownId === tipId) return state;
  return { ...state, lastShownDay: today, lastShownId: tipId };
}

/** Dismiss one tip forever; the rotation moves on tomorrow. */
export function dismissFeatureTip(state: FeatureTipState, tipId: string): FeatureTipState {
  if (state.dismissed.includes(tipId)) return state;
  return { ...state, dismissed: [...state.dismissed, tipId] };
}

/** Opt out of the rotation entirely. */
export function optOutFeatureTips(state: FeatureTipState): FeatureTipState {
  return state.optedOut ? state : { ...state, optedOut: true };
}
