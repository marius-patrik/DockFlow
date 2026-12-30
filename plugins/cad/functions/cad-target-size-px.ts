import type { CadAccessibilityState } from '../cad-types';

/** Minimum touch target px: large-targets pref or shell touch mode → 44. */
export function cadTargetSizePx(
  prefs: CadAccessibilityState['prefs'],
  shellTouchMode: boolean,
): number {
  return prefs.largeTargets || shellTouchMode ? 44 : 28;
}
