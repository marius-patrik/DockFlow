import type { MotionRect } from './origin-transform-origin';

/** One remembered activation: which panel it targets (null = generic
 * surface such as a dialog) and where the activating control sat. */
export interface RememberedMotionOrigin {
  panelId: string | null;
  rect: MotionRect;
  at: number;
}

/** Shared slot written by remember-motion-origin, read once by
 * take-motion-origin. Module state, not persisted: an origin is only
 * meaningful for the activation that immediately follows it. */
export const motionOriginStore: { current: RememberedMotionOrigin | null } = {
  current: null,
};
