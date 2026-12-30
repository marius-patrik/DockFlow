import type { FeatureTipState } from './feature-tip';

/** Dismiss one tip forever; the rotation moves on tomorrow. */
export function dismissFeatureTip(state: FeatureTipState, tipId: string): FeatureTipState {
  if (state.dismissed.includes(tipId)) return state;
  return { ...state, dismissed: [...state.dismissed, tipId] };
}
