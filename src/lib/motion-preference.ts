/**
 * Motion preference hooks (contract docs/plans/ux-phase5.md). The pure
 * resolver lives in motion-preference/resolve-motion-preference.ts;
 * these hooks feed it the live `appearance.motion` setting and the OS
 * `prefers-reduced-motion` query (one shared matchMedia listener), so
 * JS-driven motion — dock magnification, animated icons — honours the
 * same preference the CSS motion block in index.css does.
 */
import { useSyncExternalStore } from 'react';
import { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
import {
  type MotionPreference,
  resolveMotionPreference,
} from '@/lib/motion-preference/resolve-motion-preference';
import { useSetting } from '@/lib/settings';

export { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
export {
  type MotionPreference,
  resolveMotionPreference,
} from '@/lib/motion-preference/resolve-motion-preference';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
let reducedMotionQuery: MediaQueryList | null = null;

function subscribeOsReducedMotion(onChange: () => void): () => void {
  reducedMotionQuery ??= window.matchMedia(REDUCED_MOTION_QUERY);
  reducedMotionQuery.addEventListener('change', onChange);
  return () => reducedMotionQuery?.removeEventListener('change', onChange);
}

function osReducedMotionSnapshot(): boolean {
  reducedMotionQuery ??= window.matchMedia(REDUCED_MOTION_QUERY);
  return reducedMotionQuery.matches;
}

/** Live OS `prefers-reduced-motion`, one shared listener. */
export function useOsReducedMotion(): boolean {
  return useSyncExternalStore(subscribeOsReducedMotion, osReducedMotionSnapshot, () => false);
}

/** Resolved motion preference, live to setting and OS changes. */
export function useMotionPreference(): MotionPreference {
  const setting = useSetting<string | undefined>('appearance.motion');
  const osReduced = useOsReducedMotion();
  return resolveMotionPreference(setting, osReduced);
}

/** True when decorative/hover motion should stay still. */
export function useReducedMotion(): boolean {
  return !motionAllowsAnimation(useMotionPreference());
}
