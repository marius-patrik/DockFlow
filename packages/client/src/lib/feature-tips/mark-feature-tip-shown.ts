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
