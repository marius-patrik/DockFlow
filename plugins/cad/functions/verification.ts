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

export { boxOverlapVolume } from './verification/box-overlap-volume';
export { compareFeatureMatrix } from './verification/compare-feature-matrix';
export { compareMassProperties } from './verification/compare-mass-properties';
export { compareStepRoundTrip } from './verification/compare-step-round-trip';
export { runPureVerification } from './verification/run-pure-verification';
export { verificationCatalogue } from './verification/verification-catalogue';
export type {
  CadHarnessId,
  CadVerificationCheck,
} from './verification/verification-fixtures';
/** One function per file under ./verification/; this entry re-exports the public surface. */
export {
  CAD_FEATURE_MATRIX,
  CAD_FIXTURES,
  CAD_HARNESSES,
} from './verification/verification-fixtures';
export { verificationReport } from './verification/verification-report';
