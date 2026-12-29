/**
 * Web, interactive & export-assets engine (parity §22/§24, slice 9).
 * Pure planning/transform logic: Export for Screens + Asset Export
 * rows (scales, suffixes, naming templates, icon presets), slices +
 * image maps, Save for Web palettes/colour tables/SVG options,
 * colour-vision simulation, contrast reporting and the accessibility
 * tree. Rendering (sharp/pdf-lib/zip) lives server-side.
 */

export type { PlannedExport } from './web-export/part-01';
/** Split into declaration parts under ./web-export/ so no single file is a god-file. */
export {
  accessibilityTree,
  animatedSvgMarkup,
  collectAsset,
  defaultExportRows,
  exportFilename,
  iconPresetRows,
  imageMapHtml,
  optimizeSvg,
  planArtboardExports,
  planAssetExports,
  quantizePalette,
  resolveExportSize,
  setObjectWebAttributes,
  simulateColourVision,
  simulateDocumentPalette,
  slicesFromGuides,
  slicesFromSelection,
  svgSlug,
  textContrastReport,
} from './web-export/part-01';
export type { BatchExportProgress } from './web-export/part-02';
export {
  addSliceFromDrag,
  advanceBatchProgress,
  applyColourTableEdits,
  colourTableRows,
  createBatchProgress,
  hyperlinkTargets,
  hyperlinkTargetsForBoard,
  normalizeHexColour,
  sliceFromDrag,
  updateSliceOptions,
} from './web-export/part-02';
