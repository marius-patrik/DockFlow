import type { BlenderWorldMist } from './scene-types';

/** Mist factor 0..1 at a camera distance (and optional height):
 * 0 before start, 1 at start+depth, shaped by the falloff; height
 * fades mist out above the mist height when set. */
export function mistFactor(mist: BlenderWorldMist, distance: number, height = 0): number {
  if (!mist.use) return 0;
  const t = Math.min(1, Math.max(0, (distance - mist.start) / mist.depth));
  let factor =
    mist.falloff === 'linear' ? t : mist.falloff === 'inverseQuadratic' ? 1 - (1 - t) ** 2 : t * t;
  if (mist.height > 0) factor *= Math.min(1, Math.max(0, 1 - height / mist.height));
  return factor;
}
