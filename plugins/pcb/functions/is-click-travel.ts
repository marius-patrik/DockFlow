import { CLICK_THRESHOLD_PX } from './board-canvas';

/** True when pointer travel stayed a click, not a drag. */
export function isClickTravel(
  startPx: [number, number],
  endPx: [number, number],
  thresholdPx = CLICK_THRESHOLD_PX,
): boolean {
  return Math.hypot(endPx[0] - startPx[0], endPx[1] - startPx[1]) <= thresholdPx;
}
