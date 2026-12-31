/** Vertical field of view (degrees) for a 24 mm-high sensor. */
export function focalLengthToFovDeg(focalLengthMm: number): number {
  return (2 * Math.atan(12 / Math.max(1, focalLengthMm)) * 180) / Math.PI;
}
