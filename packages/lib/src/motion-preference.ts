/**
 * Motion preference hooks (contract .agents/plans/ux-phase5.md). The pure
 * resolver lives in motion-preference/resolve-motion-preference.ts;
 * these hooks feed it the live `appearance.motion` setting and the OS
 * `prefers-reduced-motion` query (one shared matchMedia listener), so
 * JS-driven motion — dock magnification, animated icons — honours the
 * same preference the CSS motion block in index.css does.
 */
import { useSyncExternalStore } from 'react';
import { motionAllowsAnimation } from './motion-preference/motion-allows-animation';
import {
  type MotionPreference,
  resolveMotionPreference,
} from './motion-preference/resolve-motion-preference';
import { useSetting } from './settings';

export type { MotionPreference } from './motion-preference/resolve-motion-preference';

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Mutable media-query cache shared by the split motion-preference units. */
export const motionPreferenceState: { reducedMotionQuery: MediaQueryList | null } = {
  reducedMotionQuery: null,
};

function subscribeOsReducedMotion(onChange: () => void): () => void {
  motionPreferenceState.reducedMotionQuery ??= window.matchMedia(REDUCED_MOTION_QUERY);
  motionPreferenceState.reducedMotionQuery.addEventListener('change', onChange);
  return () => motionPreferenceState.reducedMotionQuery?.removeEventListener('change', onChange);
}

function osReducedMotionSnapshot(): boolean {
  motionPreferenceState.reducedMotionQuery ??= window.matchMedia(REDUCED_MOTION_QUERY);
  return motionPreferenceState.reducedMotionQuery.matches;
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
