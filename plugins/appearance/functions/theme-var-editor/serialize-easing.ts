import type { EasingCurve } from './types';

function trimNumber(value: number): string {
  return `${Math.round(value * 1000) / 1000}`;
}

/** Serialise an easing curve as `cubic-bezier(x1, y1, x2, y2)`. */
export function serializeEasing(curve: EasingCurve): string {
  return `cubic-bezier(${trimNumber(curve.x1)}, ${trimNumber(curve.y1)}, ${trimNumber(curve.x2)}, ${trimNumber(curve.y2)})`;
}
