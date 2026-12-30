/**
 * CAM additive, cutting and inspection (Fusion parity §13, slice 13):
 * FFF/SLA/SLS/metal machine definitions, build-orientation
 * optimisation with support generation, slicing and 3MF export
 * (part + supports), laser/plasma/waterjet cutting toolpaths with
 * kerf compensation and sheet nesting (incl. sheet-metal flat
 * patterns), measured-point deviation inspection, and in-process
 * stock verification after each operation. Pure and deterministic;
 * the server zips the 3MF parts. Units: mm.
 */

export { additiveBuild } from './cam-additive/additive-build';
export type { CuttingProcess } from './cam-additive/additive-catalogue';
/** One function per file under ./cam-additive/; this entry re-exports the public surface. */
export { ADDITIVE_MACHINES, CUTTING_PROCESSES } from './cam-additive/additive-catalogue';
export { additiveOrientationCandidates } from './cam-additive/additive-orientation-candidates';

export { cuttingParameters } from './cam-additive/cutting-parameters';
export { cuttingToolpath } from './cam-additive/cutting-toolpath';
export { inspectionDeviation } from './cam-additive/inspection-deviation';
export { nestParts } from './cam-additive/nest-parts';
export { stockVerification } from './cam-additive/stock-verification';
