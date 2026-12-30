import type { CadAccessibilityState } from '../cad-types';
import { reducedMotionDecision } from '../music-accessibility';

/**
 * Reduced-motion decision for turntable/animation: CAD pref wins,
 * otherwise the shell/system setting (passed in) decides.
 */
export function cadMotionDecision(
  prefs: CadAccessibilityState['prefs'],
  systemReduced: boolean,
): { reduced: boolean; fpsCap: number } {
  return reducedMotionDecision(prefs.motion, systemReduced);
}
