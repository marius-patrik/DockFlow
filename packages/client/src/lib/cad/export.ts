/**
 * CAD export engine (Fusion parity §1, slice 23; contract
 * .agents/requirements/cad-export.md): format catalogue with honest writer
 * status, pure mesh/2D/data writers over tessellated bodies from the
 * OCCT kernel, refinement (max-edge subdivision), BOM + parameters
 * tables. STEP/IGES solids and ZIP/XLSX packaging live server-side
 * (kernel + jszip/exceljs); everything here is deterministic and
 * unit-tested, including round-trips through the import parsers.
 */

export type {
  CadExportBody,
  CadExportUnit,
} from '@dockflow/plugin-cad/functions/export/part-01';
/** Split into declaration parts under ./export/ so no single file is a god-file. */
export {
  bodiesTo3mfModel,
  bodiesToObj,
  bodiesToStlAscii,
  bodiesToStlBinary,
  CAD_EXPORT_FORMATS,
  cadExportFormat,
  exportBodyAppearance,
  exportUnitScale,
  hexToRgb01,
  safeExportFilename,
  subdivideMeshToMaxEdge,
} from '@dockflow/plugin-cad/functions/export/part-01';

export {
  arcCentre,
  bodiesToGltf,
  bodiesToPly,
  bodiesToUsda,
  bomRows,
  bomToCsv,
  camToolListCsv,
  parametersTableCsv,
  sketchesToDxf,
} from '@dockflow/plugin-cad/functions/export/part-02';
