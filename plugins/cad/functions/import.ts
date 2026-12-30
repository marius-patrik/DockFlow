/**
 * Import engine (Fusion parity §1): format catalogue with honest
 * decoder status, detection, DXF/SVG sketch parsers, STL/OBJ/PLY/3MF
 * mesh parsers, mesh analysis + healing, unit scaling, and the
 * standard-part catalogue. Pure — the server procedures in
 * `packages/server/src/cad-import.ts` and the panel share this exactly.
 * STEP/IGES solids decode in the OCCT kernel, not here.
 */

/** One function per file under ./import/; this entry re-exports the public surface. */
export { analyseMesh } from './import/analyse-mesh';
export { detectImportFormat } from './import/detect-import-format';
export { encodeMeshForFeature } from './import/encode-mesh-for-feature';
export { healMesh } from './import/heal-mesh';
export type {
  CadImportedMesh,
  CadImportFormat,
  CadImportUnit,
} from './import/import-types';
export { CAD_IMPORT_FORMATS } from './import/import-types';
export { importUnitScale } from './import/import-unit-scale';
export { parseDxf } from './import/parse-dxf';
export { parseObj } from './import/parse-obj';
export { parsePly } from './import/parse-ply';
export { parseStl } from './import/parse-stl';
export { parseSvg } from './import/parse-svg';
export { parse3mfModel } from './import/parse3mf-model';
export { scaleMesh } from './import/scale-mesh';
export { scaleSketch } from './import/scale-sketch';
export type { CadImportedSketch } from './import/sketch-import-types';
export { standardPartDesign } from './import/standard-part-design';
export { standardPartFeatures } from './import/standard-part-features';
export { CAD_STANDARD_PARTS } from './import/standard-parts';
