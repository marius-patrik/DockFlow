import type { LatticeStatistics } from './evaluate-lattice';
import { latticeRestPoint } from './lattice-rest-point';
import type { BlenderLattice, Vec3 } from './scene-types';

export function latticeStatistics(lattice: BlenderLattice): LatticeStatistics {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let maxDisplacement = 0;
  lattice.points.forEach((point, index) => {
    const u = index % lattice.resolutionU;
    const v = Math.floor(index / lattice.resolutionU) % lattice.resolutionV;
    const w = Math.floor(index / (lattice.resolutionU * lattice.resolutionV));
    const rest = latticeRestPoint(lattice, u, v, w);
    maxDisplacement = Math.max(
      maxDisplacement,
      Math.hypot(point[0] - rest[0], point[1] - rest[1], point[2] - rest[2]),
    );
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis] as number, point[axis] as number);
      max[axis] = Math.max(max[axis] as number, point[axis] as number);
    }
  });
  return {
    resolutionU: lattice.resolutionU,
    resolutionV: lattice.resolutionV,
    resolutionW: lattice.resolutionW,
    pointCount: lattice.points.length,
    interpolationU: lattice.interpolationU,
    interpolationV: lattice.interpolationV,
    interpolationW: lattice.interpolationW,
    useOutside: lattice.useOutside,
    bounds: { min, max },
    maxDisplacement,
  };
}
