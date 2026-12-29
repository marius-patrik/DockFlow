/**
 * Long-press = context menu for touch (UX §11): a touch held still
 * for the threshold fires once; moving beyond the slop, lifting, or
 * a second touch cancels. Pure state machine — the host owns timers
 * and event dispatch.
 */
export interface LongPressPoint {
  pointerId: number;
  x: number;
  y: number;
  at: number;
}

export interface LongPressRecognizer {
  down(point: LongPressPoint): void;
  move(point: LongPressPoint): void;
  up(pointerId: number): void;
  /** True exactly once when the held press crosses the threshold. */
  poll(at: number): LongPressPoint | null;
}

export const LONG_PRESS_MS = 500;
export const LONG_PRESS_SLOP_PX = 10;

export function createLongPressRecognizer(
  thresholdMs = LONG_PRESS_MS,
  slopPx = LONG_PRESS_SLOP_PX,
): LongPressRecognizer {
  let active: LongPressPoint | null = null;
  let fired = false;
  return {
    down(point) {
      active = active === null ? point : null;
      fired = false;
    },
    move(point) {
      if (!active || point.pointerId !== active.pointerId) return;
      if (Math.hypot(point.x - active.x, point.y - active.y) > slopPx) active = null;
    },
    up(pointerId) {
      if (active?.pointerId === pointerId) active = null;
    },
    poll(at) {
      if (!active || fired || at - active.at < thresholdMs) return null;
      fired = true;
      return active;
    },
  };
}
