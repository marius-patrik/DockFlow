export type { MotionPreference } from '@dockflow/lib/motion-preference/resolve-motion-preference';

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** Mutable media-query cache shared by the split motion-preference units. */
export const motionPreferenceState: { reducedMotionQuery: MediaQueryList | null } = {
  reducedMotionQuery: null,
};
