/**
 * Simulation engine (Fusion parity §11): structured voxel hex-8 FEA
 * over the recomputed body mesh (element occupancy by ray casting),
 * solved server-side so agents via `cad.simulation*` MCP tools get
 * exactly the human's studies. Linear static stress (von Mises,
 * principal, displacement, strain, safety factor, reactions),
 * deformation-plasticity nonlinear iteration, modal frequencies
 * (inverse iteration, lumped mass), steady/transient thermal,
 * thermal stress, initial-stress buckling, S-N fatigue, SIMP-lite
 * shape optimisation densities, mesh quality + convergence.
 * Units: mm, N, MPa (= N/mm²), °C. E is GPa in the material library.
 */

/** Split into declaration parts under ./simulation/ so no single file is a god-file. */
export {
  SIMULATION_STUDY_TYPES,
  normalizeStudy,
  pointInMesh,
  principalStresses,
  fatigueLifeCycles,
} from './simulation/part-01';
export type { SimulationInput } from './simulation/part-01';
export { solveSimulation, probeResult, compareResults, studyMaterial } from './simulation/part-02';
