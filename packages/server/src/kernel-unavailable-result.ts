import type { CadRecomputeResult } from '@dockflow/plugin-cad/functions/cad-types';

/** Empty result when the OCCT kernel is absent (e.g. Windows desktop
 * without cad-venv): the panel opens and edits sketches, geometry
 * recompute reports a warning instead of failing panel load. */
export function kernelUnavailableResult(): CadRecomputeResult {
  return {
    mesh: { positions: [], indices: [] },
    mass: {
      volume: 0,
      area: 0,
      centroid: [0, 0, 5],
      inertia: [0, 0, 0],
      bbox: { min: [-25, -15, 0], max: [25, 15, 10] },
    },
    featureStates: [],
    warnings: [
      'CAD kernel (OCCT) is not installed on this server; geometry recompute is unavailable',
    ],
    referenceGeometry: [],
  };
}
