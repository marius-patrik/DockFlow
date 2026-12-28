/**
 * Import engine (Fusion parity §1): format catalogue with honest
 * decoder status, detection, DXF/SVG sketch parsers, STL/OBJ/PLY/3MF
 * mesh parsers, mesh analysis + healing, unit scaling, and the
 * standard-part catalogue. Pure — the server procedures in
 * `src/server/cad-import.ts` and the panel share this exactly.
 * STEP/IGES solids decode in the OCCT kernel, not here.
 */

export type {
  CadHealReport,
  CadImportedBody,
  CadImportedMesh,
  CadImportFormat,
  CadImportFormatId,
  CadImportUnit,
  CadMeshAnalysis,
} from './import/part-01';
/** Split into declaration parts under ./import/ so no single file is a god-file. */
export {
  analyseMesh,
  CAD_IMPORT_FORMATS,
  detectImportFormat,
  healMesh,
  importFormatByExtension,
  importUnitScale,
  parseObj,
  parseStl,
  scaleMesh,
} from './import/part-01';
export type { CadImportedSketch } from './import/part-02';
export { parse3mfModel, parseDxf, parsePly } from './import/part-02';
export type { CadStandardPart } from './import/part-03';
export {
  CAD_STANDARD_PARTS,
  encodeMeshForFeature,
  MAX_STORED_TRIANGLES,
  parseSvg,
  scaleSketch,
  standardPartDesign,
  standardPartFeatures,
} from './import/part-03';
