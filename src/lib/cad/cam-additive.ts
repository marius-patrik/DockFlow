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

export type { CuttingProcess } from './cam-additive/part-01';
/** Split into declaration parts under ./cam-additive/ so no single file is a god-file. */
export {
  ADDITIVE_MACHINES,
  additiveBuild,
  additiveOrientationCandidates,
  CUTTING_PROCESSES,
} from './cam-additive/part-01';

export {
  cuttingParameters,
  cuttingToolpath,
  inspectionDeviation,
  nestParts,
  stockVerification,
} from './cam-additive/part-02';
