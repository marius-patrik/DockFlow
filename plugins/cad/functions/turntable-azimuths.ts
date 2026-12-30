/** Turntable camera azimuths for a frame count (full 360° loop). */
export function turntableAzimuths(frames: number, startDeg = 35): number[] {
  const count = Math.max(1, Math.min(360, Math.round(frames)));
  return Array.from({ length: count }, (_, index) => startDeg + (360 * index) / count);
}
