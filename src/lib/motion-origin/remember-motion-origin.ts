import { motionOriginStore } from './motion-origin-store';
import type { MotionRect } from './origin-transform-origin';

/** Remember where the control that is about to open a panel/dialog
 * sits, so the surface can animate from it. `panelId` null records a
 * generic activation (dialogs); a panel id only ever animates that
 * panel, never a neighbour that happens to mount in the same tick. */
export function rememberMotionOrigin(
  panelId: string | null,
  rect: MotionRect,
  now: number = Date.now(),
): void {
  motionOriginStore.current = { panelId, rect, at: now };
}
