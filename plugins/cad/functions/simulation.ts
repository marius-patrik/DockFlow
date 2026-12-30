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

export { compareResults } from './simulation/compare-results';
/** One function per file under ./simulation/; this entry re-exports the public surface. */
export { fatigueLifeCycles } from './simulation/fatigue-life-cycles';
export { pointInMesh } from './simulation/point-in-mesh';
export { principalStresses } from './simulation/principal-stresses';
export { probeResult } from './simulation/probe-result';
export { SIMULATION_STUDY_TYPES } from './simulation/simulation-types';
export { solveSimulation } from './simulation/solve-simulation';
export { studyMaterial } from './simulation/study-material';
