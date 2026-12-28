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

/** Split into declaration parts under ./verification/ so no single file is a god-file. */
export {
  CAD_HARNESSES,
  CAD_FIXTURES,
  compareMassProperties,
  compareStepRoundTrip,
  CAD_FEATURE_MATRIX,
} from './verification/part-01';
export type {
  CadHarnessId,
  CadVerificationCheck,
  CadVerificationReport,
  CadFixture,
  CadFeatureMatrixEntry,
} from './verification/part-01';
export {
  compareFeatureMatrix,
  sheetMetalHarness,
  simulationHarness,
  camHarness,
  drawingHarness,
  boxOverlapVolume,
  assemblyHarness,
  sketchSolverHarness,
  runPureVerification,
  verificationReport,
  verificationCatalogue,
} from './verification/part-02';
