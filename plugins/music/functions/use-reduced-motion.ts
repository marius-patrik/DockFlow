import { motionAllowsAnimation } from '@dockflow/lib/motion-preference/motion-allows-animation';
import { useMotionPreference } from './use-motion-preference';

/** True when decorative/hover motion should stay still. */
export function useReducedMotion(): boolean {
  return !motionAllowsAnimation(useMotionPreference());
}
