/**
 * Import engine (Fusion parity §1): format catalogue with honest
 * decoder status, detection, DXF/SVG sketch parsers, STL/OBJ/PLY/3MF
 * mesh parsers, mesh analysis + healing, unit scaling, and the
 * standard-part catalogue. Pure — the server procedures in
 * `packages/server/src/cad-import.ts` and the panel share this exactly.
 * STEP/IGES solids decode in the OCCT kernel, not here.
 */

export type {
  CadImportedMesh,
  CadImportFormat,
  CadImportUnit,
} from './import/part-01';
/** Split into declaration parts under ./import/ so no single file is a god-file. */
export {
  analyseMesh,
  CAD_IMPORT_FORMATS,
  detectImportFormat,
  healMesh,
  importUnitScale,
  parseObj,
  parseStl,
  scaleMesh,
} from './import/part-01';
export type { CadImportedSketch } from './import/part-02';
export {
  parse3mfModel,
  parseDxf,
  parsePly,
} from './import/part-02';

export {
  CAD_STANDARD_PARTS,
  encodeMeshForFeature,
  parseSvg,
  scaleSketch,
  standardPartDesign,
  standardPartFeatures,
} from './import/part-03';
