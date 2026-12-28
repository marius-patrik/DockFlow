/**
 * CAM engine (Fusion parity §13, slice 12): manufacturing setups with
 * stock/WCS/machine/fixture/avoid surfaces, a tool library with
 * geometry/flutes/material/holder/stick-out, cutting-data presets per
 * tool × workpiece material, operation templates, and server-side 2D
 * toolpath generation (face, adaptive clearing, pocket, contour with
 * compensation/leads/tabs, slot, thread milling, bore, engrave, trace,
 * chamfer, drilling cycles incl. tapping). Moves are emitted in work
 * coordinates; the same generation serves the panel and agents via
 * `cad.cam*` MCP tools. Pure and deterministic. Units: mm, mm/min, rpm.
 */

/** Split into declaration parts under ./cam/ so no single file is a god-file. */
export {
  applyCamTemplate,
  CAM_CUTTING_PRESETS,
  CAM_MACHINES,
  CAM_TOOL_LIBRARY,
  camMaterialGroup,
  camSetupHash,
  camSetupStale,
  camSpeedsFeeds,
  camToolsForDesign,
  exportCamTools,
  geometryPolygon,
  importCamTools,
  normalizeCamTool,
  offsetPolygon,
  resolveStockBounds,
} from './cam/part-01';
export { generateCamToolpaths } from './cam/part-02';
