/**
 * Import engine (Fusion parity §1): format catalogue with honest
 * decoder status, detection, DXF/SVG sketch parsers, STL/OBJ/PLY/3MF
 * mesh parsers, mesh analysis + healing, unit scaling, and the
 * standard-part catalogue. Pure — the server procedures in
 * `src/server/cad-import.ts` and the panel share this exactly.
 * STEP/IGES solids decode in the OCCT kernel, not here.
 */

/** Split into declaration parts under ./import/ so no single file is a god-file. */
export {
  CAD_IMPORT_FORMATS,
  importFormatByExtension,
  detectImportFormat,
  importUnitScale,
  analyseMesh,
  healMesh,
  scaleMesh,
  parseStl,
  parseObj,
} from './import/part-01';
export type {
  CadImportFormatId,
  CadImportFormat,
  CadImportUnit,
  CadImportedBody,
  CadImportedMesh,
  CadMeshAnalysis,
  CadHealReport,
} from './import/part-01';
export { parsePly, parse3mfModel, parseDxf } from './import/part-02';
export type { CadImportedSketch } from './import/part-02';
export {
  parseSvg,
  scaleSketch,
  MAX_STORED_TRIANGLES,
  encodeMeshForFeature,
  CAD_STANDARD_PARTS,
  standardPartFeatures,
  standardPartDesign,
} from './import/part-03';
export type { CadStandardPart } from './import/part-03';
