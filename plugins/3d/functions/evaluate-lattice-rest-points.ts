import { latticeRestPoint } from './lattice-rest-point';
import type { Vec3 } from './scene-types';

export function restPoints(resolutionU: number, resolutionV: number, resolutionW: number): Vec3[] {
  const points: Vec3[] = [];
  for (let w = 0; w < resolutionW; w++) {
    for (let v = 0; v < resolutionV; v++) {
      for (let u = 0; u < resolutionU; u++) {
        points.push(latticeRestPoint({ resolutionU, resolutionV, resolutionW }, u, v, w));
      }
    }
  }
  return points;
}
