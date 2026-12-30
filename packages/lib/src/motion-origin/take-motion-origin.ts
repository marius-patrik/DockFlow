import { motionOriginStore } from './motion-origin-store';
import type { MotionRect } from './origin-transform-origin';

/** How long an activation origin stays usable. Panel mounts and dialog
 * opens land within a frame or two of the click; anything older is a
 * layout restore or a programmatic open and animates from nowhere. */
export const MOTION_ORIGIN_FRESH_MS = 1500;

/**
 * Consume the remembered origin for `panelId` (null = generic surface).
 * Returns the rect only when it is fresh and addressed to this surface;
 * a fresh origin for a different panel is left in place for its owner,
 * a stale one is dropped so it can never fire late.
 */
export function takeMotionOrigin(
  panelId: string | null,
  now: number = Date.now(),
): MotionRect | null {
  const remembered = motionOriginStore.current;
  if (!remembered) return null;
  if (now - remembered.at > MOTION_ORIGIN_FRESH_MS) {
    motionOriginStore.current = null;
    return null;
  }
  if (remembered.panelId !== panelId) return null;
  motionOriginStore.current = null;
  return remembered.rect;
}
