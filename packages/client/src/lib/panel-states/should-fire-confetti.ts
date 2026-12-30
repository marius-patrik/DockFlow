import { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
import type { MotionPreference } from '@/lib/motion-preference/resolve-motion-preference';

export function shouldFireConfetti(preference: MotionPreference): boolean {
  return motionAllowsAnimation(preference);
}
