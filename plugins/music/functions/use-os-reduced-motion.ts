import { useSyncExternalStore } from 'react';
import { motionPreferenceState, REDUCED_MOTION_QUERY } from './motion-preference';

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
