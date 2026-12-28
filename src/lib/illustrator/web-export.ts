/**
 * Web, interactive & export-assets engine (parity §22/§24, slice 9).
 * Pure planning/transform logic: Export for Screens + Asset Export
 * rows (scales, suffixes, naming templates, icon presets), slices +
 * image maps, Save for Web palettes/colour tables/SVG options,
 * colour-vision simulation, contrast reporting and the accessibility
 * tree. Rendering (sharp/pdf-lib/zip) lives server-side.
 */

/** Split into declaration parts under ./web-export/ so no single file is a god-file. */
export {
  formatExtension,
  defaultExportRows,
  resolveExportSize,
  sanitizeFilename,
  exportFilename,
  planArtboardExports,
  planAssetExports,
  iconPresetRows,
  collectAsset,
  slicesFromSelection,
  slicesFromGuides,
  imageMapHtml,
  svgSlug,
  quantizePalette,
  optimizeSvg,
  animatedSvgMarkup,
  simulateColourVision,
  simulateDocumentPalette,
  textContrastReport,
  accessibilityTree,
  setObjectWebAttributes,
} from './web-export/part-01';
export type {
  ExportSize,
  PlannedExport,
  PaletteMethod,
  SvgWebOptions,
  ColourVisionType,
  AccessibilityNode,
  SliceDragOptions,
} from './web-export/part-01';
export {
  sliceFromDrag,
  addSliceFromDrag,
  updateSliceOptions,
  normalizeHexColour,
  applyColourTableEdits,
  colourTableRows,
  hyperlinkTargets,
  hyperlinkTargetsForBoard,
  createBatchProgress,
  advanceBatchProgress,
} from './web-export/part-02';
export type {
  ColourTableResult,
  ColourTableRow,
  HyperlinkTarget,
  BatchExportPhase,
  BatchExportProgress,
} from './web-export/part-02';
