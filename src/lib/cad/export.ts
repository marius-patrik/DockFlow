/**
 * CAD export engine (Fusion parity §1, slice 23; contract
 * docs/plans/cad-export.md): format catalogue with honest writer
 * status, pure mesh/2D/data writers over tessellated bodies from the
 * OCCT kernel, refinement (max-edge subdivision), BOM + parameters
 * tables. STEP/IGES solids and ZIP/XLSX packaging live server-side
 * (kernel + jszip/exceljs); everything here is deterministic and
 * unit-tested, including round-trips through the import parsers.
 */

/** Split into declaration parts under ./export/ so no single file is a god-file. */
export {
  CAD_EXPORT_FORMATS,
  cadExportFormat,
  exportUnitScale,
  dxfInsunits,
  safeExportFilename,
  exportBodyAppearance,
  hexToRgb01,
  triangleNormal,
  subdivideMeshToMaxEdge,
  bodiesToStlBinary,
  bodiesToStlAscii,
  bodiesToObj,
  bodiesTo3mfModel,
} from './export/part-01';
export type {
  CadExportKind,
  CadExportUnit,
  CadExportFormat,
  CadExportBody,
} from './export/part-01';
export {
  bodiesToGltf,
  bodiesToUsda,
  bodiesToPly,
  arcCentre,
  sketchesToDxf,
  bomRows,
  bomToCsv,
  parametersTableCsv,
  camToolListCsv,
} from './export/part-02';
export type { CadBomRow } from './export/part-02';
