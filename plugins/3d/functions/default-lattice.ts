import { restPoints } from './evaluate-lattice-rest-points';
import type { BlenderLattice } from './scene-types';

export function defaultLattice(): BlenderLattice {
  return {
    points: restPoints(2, 2, 2),
    resolutionU: 2,
    resolutionV: 2,
    resolutionW: 2,
    interpolationU: 'bspline',
    interpolationV: 'bspline',
    interpolationW: 'bspline',
    useOutside: false,
  };
}
