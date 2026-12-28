/**
 * Verification harness (Fusion parity §20): fixture corpus with
 * analytic reference mass properties, a feature matrix with canonical
 * inputs, and named harnesses (mass, STEP round-trip, assembly,
 * sheet-metal, simulation, CAM, drawing, sketch solver). Every check
 * states its tolerance and analytic source; a box flips only on a
 * named check here. Pure and server-safe — kernel recomputes are
 * injected by the caller (server procedure / smoke), so the same
 * report backs the panel, MCP agents, unit tests and cad-smoke.
 */

export type {
  CadFeatureMatrixEntry,
  CadFixture,
  CadHarnessId,
  CadVerificationCheck,
  CadVerificationReport,
} from './verification/part-01';
/** Split into declaration parts under ./verification/ so no single file is a god-file. */
export {
  CAD_FEATURE_MATRIX,
  CAD_FIXTURES,
  CAD_HARNESSES,
  compareMassProperties,
  compareStepRoundTrip,
} from './verification/part-01';
export {
  assemblyHarness,
  boxOverlapVolume,
  camHarness,
  compareFeatureMatrix,
  drawingHarness,
  runPureVerification,
  sheetMetalHarness,
  simulationHarness,
  sketchSolverHarness,
  verificationCatalogue,
  verificationReport,
} from './verification/part-02';
