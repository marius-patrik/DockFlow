import type { CadCanvas } from '../cad-types';

/**
 * Two-point canvas calibration: the marked image span (fractions of
 * the canvas width) is a known distance, so the full width scales to
 * distance / span. Returns the recalibrated canvas.
 */
export function calibrateCanvas(
  canvas: CadCanvas,
  from: number,
  to: number,
  distanceMm: number,
): CadCanvas {
  const span = Math.abs(to - from);
  if (!(span > 0) || !(distanceMm > 0)) {
    throw new Error('canvas calibration needs two distinct points and a positive distance');
  }
  return {
    ...canvas,
    width: distanceMm / span,
    calibration: { from, to, distanceMm },
  };
}
