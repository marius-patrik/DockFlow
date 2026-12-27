import { FEATURE_TIPS, type FeatureTip, type FeatureTipState } from './feature-tip';

/**
 * The one tip for `today` (local YYYY-MM-DD), or null. Capped
 * frequency: the same tip all day, the next undismissed tip the next
 * day (wrapping), nothing after a dismissal that day, and nothing
 * ever once every tip is dismissed or the user opted out.
 */
export function pickFeatureTip(state: FeatureTipState, today: string): FeatureTip | null {
  if (state.optedOut) return null;
  const dismissed = new Set(state.dismissed);
  const available = FEATURE_TIPS.filter((tip) => !dismissed.has(tip.id));
  if (available.length === 0) return null;

  if (state.lastShownDay === today) {
    // Stable within the day; a tip dismissed today stays gone today.
    return available.find((tip) => tip.id === state.lastShownId) ?? null;
  }
  if (!state.lastShownId) return available[0] ?? null;

  const lastIndex = FEATURE_TIPS.findIndex((tip) => tip.id === state.lastShownId);
  for (let step = 1; step <= FEATURE_TIPS.length; step += 1) {
    const candidate = FEATURE_TIPS[(lastIndex + step) % FEATURE_TIPS.length];
    if (candidate && !dismissed.has(candidate.id)) return candidate;
  }
  return null;
}
