import { latticeAxisWeights } from './lattice-axis-weights';
import { latticePointIndex } from './lattice-point-index';
import type { BlenderLattice, Vec3 } from './scene-types';

/** Interpolated control-grid position at normalised box coordinates
 * (u, v, w in 0..1 across [-0.5, 0.5]^3), in lattice local space. */
export function evaluateLatticePoint(
  lattice: BlenderLattice,
  u: number,
  v: number,
  w: number,
): Vec3 {
  const weightsU = latticeAxisWeights(lattice.resolutionU, lattice.interpolationU, u);
  const weightsV = latticeAxisWeights(lattice.resolutionV, lattice.interpolationV, v);
  const weightsW = latticeAxisWeights(lattice.resolutionW, lattice.interpolationW, w);
  const out: Vec3 = [0, 0, 0];
  for (const [iw, ww] of weightsW) {
    for (const [iv, wv] of weightsV) {
      for (const [iu, wu] of weightsU) {
        const point = lattice.points[latticePointIndex(lattice, iu, iv, iw)] as Vec3;
        const weight = wu * wv * ww;
        out[0] += point[0] * weight;
        out[1] += point[1] * weight;
        out[2] += point[2] * weight;
      }
    }
  }
  return out;
}
