/**
 * Web, interactive & export-assets engine (parity §22/§24, slice 9).
 * Pure planning/transform logic: Export for Screens + Asset Export
 * rows (scales, suffixes, naming templates, icon presets), slices +
 * image maps, Save for Web palettes/colour tables/SVG options,
 * colour-vision simulation, contrast reporting and the accessibility
 * tree. Rendering (sharp/pdf-lib/zip) lives server-side.
 */

/** Split into declaration parts under ./web-export/ so no single file is a god-file. */
export { accessibilityTree } from './web-export/accessibility-tree';
export { addSliceFromDrag } from './web-export/add-slice-from-drag';
export { advanceBatchProgress } from './web-export/advance-batch-progress';
export { animatedSvgMarkup } from './web-export/animated-svg-markup';
export { applyColourTableEdits } from './web-export/apply-colour-table-edits';
export { collectAsset } from './web-export/collect-asset';
export { colourTableRows } from './web-export/colour-table-rows';
export type { BatchExportProgress } from './web-export/colour-table-types';
export { createBatchProgress } from './web-export/create-batch-progress';
export { defaultExportRows } from './web-export/default-export-rows';
export { exportFilename } from './web-export/export-filename';
export { hyperlinkTargets } from './web-export/hyperlink-targets';
export { hyperlinkTargetsForBoard } from './web-export/hyperlink-targets-for-board';
export { iconPresetRows } from './web-export/icon-preset-rows';
export { imageMapHtml } from './web-export/image-map-html';
export { normalizeHexColour } from './web-export/normalize-hex-colour';
export { optimizeSvg } from './web-export/optimize-svg';
export { planArtboardExports } from './web-export/plan-artboard-exports';
export { planAssetExports } from './web-export/plan-asset-exports';
export { quantizePalette } from './web-export/quantize-palette';
export { resolveExportSize } from './web-export/resolve-export-size';
export { setObjectWebAttributes } from './web-export/set-object-web-attributes';
export { simulateColourVision } from './web-export/simulate-colour-vision';
export { simulateDocumentPalette } from './web-export/simulate-document-palette';
export { sliceFromDrag } from './web-export/slice-from-drag';
export { slicesFromGuides } from './web-export/slices-from-guides';
export { slicesFromSelection } from './web-export/slices-from-selection';
export { svgSlug } from './web-export/svg-slug';
export { textContrastReport } from './web-export/text-contrast-report';
export { updateSliceOptions } from './web-export/update-slice-options';
export type { PlannedExport } from './web-export/web-export-types';
