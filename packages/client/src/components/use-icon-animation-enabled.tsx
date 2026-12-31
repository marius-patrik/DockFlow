import { useReducedMotion } from '@/lib/use-reduced-motion';
import { useSetting } from '@/lib/use-setting';

/** Setting toggle (default on) + resolved motion preference, live. */
export function useIconAnimationEnabled(): boolean {
  const animateIcons = useSetting<boolean | undefined>('appearance.animateIcons');
  const reducedMotion = useReducedMotion();
  return animateIcons !== false && !reducedMotion;
}
