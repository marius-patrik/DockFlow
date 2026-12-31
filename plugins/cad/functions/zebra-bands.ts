import { faceNormal } from './viewport-interaction-face-normal';
import type { CadVec3 } from './viewport-types';

/** Zebra band index per face from normal·view (surface-continuity readout). */
export function zebraBands(
  positions: number[],
  indices: number[],
  viewDirection: CadVec3,
  bandCount = 8,
): number[] {
  const viewLength = Math.hypot(...viewDirection) || 1;
  const view = viewDirection.map((v) => v / viewLength);
  const bands: number[] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const normal = faceNormal(positions, indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0);
    const facing = Math.abs(
      normal[0] * (view[0] ?? 0) + normal[1] * (view[1] ?? 0) + normal[2] * (view[2] ?? 0),
    );
    bands.push(Math.min(bandCount - 1, Math.floor(facing * bandCount)));
  }
  return bands;
}
