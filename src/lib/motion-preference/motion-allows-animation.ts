import type { MotionPreference } from './resolve-motion-preference';

/** Decorative/hover motion runs only at the full preference. */
export function motionAllowsAnimation(preference: MotionPreference): boolean {
  return preference === 'full';
}
