import {
  AXIS_KEY,
  INTERPOLATION_KEY,
  type LatticeOperator,
  MAX_LATTICE_POINTS,
} from './evaluate-lattice';
import { clamp } from './evaluate-lattice-clamp';
import { evaluateLatticePoint } from './evaluate-lattice-point';
import { restPoints } from './evaluate-lattice-rest-points';
import { latticePointIndex } from './lattice-point-index';
import type { BlenderLattice, Vec3 } from './scene-types';

/** Resample the grid to a new resolution, preserving the deformed
 * shape: each new point samples the old grid's interpolation at its
 * normalised position (trilinear over the old points, independent of
 * the interpolation types so identity grids stay identity). */
function resampleLattice(
  lattice: BlenderLattice,
  resolutionU: number,
  resolutionV: number,
  resolutionW: number,
): BlenderLattice {
  const probe: BlenderLattice = {
    ...lattice,
    interpolationU: 'linear',
    interpolationV: 'linear',
    interpolationW: 'linear',
  };
  const points: Vec3[] = [];
  for (let w = 0; w < resolutionW; w++) {
    for (let v = 0; v < resolutionV; v++) {
      for (let u = 0; u < resolutionU; u++) {
        points.push(
          evaluateLatticePoint(
            probe,
            resolutionU <= 1 ? 0.5 : u / (resolutionU - 1),
            resolutionV <= 1 ? 0.5 : v / (resolutionV - 1),
            resolutionW <= 1 ? 0.5 : w / (resolutionW - 1),
          ),
        );
      }
    }
  }
  return { ...lattice, points, resolutionU, resolutionV, resolutionW };
}

export function applyLatticeOperator(
  lattice: BlenderLattice,
  operator: LatticeOperator,
): BlenderLattice {
  switch (operator.type) {
    case 'movePoint': {
      if (operator.pointIndex < 0 || operator.pointIndex >= lattice.points.length) {
        throw new Error(`Lattice point index ${operator.pointIndex} out of range`);
      }
      return {
        ...lattice,
        points: lattice.points.map((point, index) =>
          index === operator.pointIndex ? ([...operator.co] as Vec3) : point,
        ),
      };
    }
    case 'setResolution': {
      const count = clamp(Math.round(operator.count), 2, 64);
      const next = {
        resolutionU: lattice.resolutionU,
        resolutionV: lattice.resolutionV,
        resolutionW: lattice.resolutionW,
        [AXIS_KEY[operator.axis]]: count,
      };
      if (next.resolutionU * next.resolutionV * next.resolutionW > MAX_LATTICE_POINTS) {
        throw new Error(`Lattice would exceed ${MAX_LATTICE_POINTS} control points`);
      }
      return resampleLattice(lattice, next.resolutionU, next.resolutionV, next.resolutionW);
    }
    case 'setInterpolation':
      return { ...lattice, [INTERPOLATION_KEY[operator.axis]]: operator.interpolation };
    case 'setUseOutside':
      return { ...lattice, useOutside: operator.useOutside };
    case 'resetPoints':
      return {
        ...lattice,
        points: restPoints(lattice.resolutionU, lattice.resolutionV, lattice.resolutionW),
      };
    case 'mirrorPoints': {
      const axisIndex = operator.axis === 'u' ? 0 : operator.axis === 'v' ? 1 : 2;
      const counts = [lattice.resolutionU, lattice.resolutionV, lattice.resolutionW];
      const points = lattice.points.map((_, index) => {
        const u = index % lattice.resolutionU;
        const v = Math.floor(index / lattice.resolutionU) % lattice.resolutionV;
        const w = Math.floor(index / (lattice.resolutionU * lattice.resolutionV));
        const coords = [u, v, w];
        coords[axisIndex] = (counts[axisIndex] as number) - 1 - (coords[axisIndex] as number);
        const source = lattice.points[
          latticePointIndex(lattice, coords[0] as number, coords[1] as number, coords[2] as number)
        ] as Vec3;
        const mirrored = [...source] as Vec3;
        mirrored[axisIndex] = -(mirrored[axisIndex] as number);
        return mirrored;
      });
      return { ...lattice, points };
    }
  }
}
