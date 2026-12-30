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

/** One function per file under ./cam/; this entry re-exports the public surface. */
export { applyCamTemplate } from './cam/apply-cam-template';
export { CAM_CUTTING_PRESETS, CAM_MACHINES, CAM_TOOL_LIBRARY } from './cam/cam-catalogue';
export { camSetupHash } from './cam/cam-setup-hash';
export { camSetupStale } from './cam/cam-setup-stale';
export { camSpeedsFeeds } from './cam/cam-speeds-feeds';
export { camToolsForDesign } from './cam/cam-tools-for-design';
export { exportCamTools } from './cam/export-cam-tools';
export { generateCamToolpaths } from './cam/generate-cam-toolpaths';
export { importCamTools } from './cam/import-cam-tools';
export { offsetPolygon } from './cam/offset-polygon';
export { resolveStockBounds } from './cam/resolve-stock-bounds';
