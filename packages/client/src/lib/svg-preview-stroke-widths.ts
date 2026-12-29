/**
 * Stroke widths for fixed-viewBox SVG previews and drawing surfaces
 * that belong to no single editor canvas. Each value is geometry in
 * its surface's own coordinate space (a 100-unit viewBox, a 100x62.5
 * GeoJSON plot, chart pixels, a non-scaling ink stroke), not theme
 * styling, so they stay named constants rather than CSS tokens.
 * Editor canvases keep their own widths beside their domain lib:
 * `cad/canvas-stroke-widths`, `kicad/canvas-stroke-widths` and
 * `illustrator/overlay-stroke-widths`.
 */

/** Diagram palette shape glyph (100-unit viewBox, non-scaling). */
export const DIAGRAM_PALETTE_GLYPH_STROKE_WIDTH = 5;

/** Document ink-equation drawing stroke (non-scaling). */
export const DOCUMENT_INK_STROKE_WIDTH = 2;

/** GitHub GeoJSON preview paths (100x62.5 viewBox). */
export const GITHUB_GEOJSON_PREVIEW_STROKE_WIDTH = 0.4;

/** GitHub STL preview polygon edges (100x75 viewBox). */
export const GITHUB_STL_PREVIEW_STROKE_WIDTH = 0.08;

/** ER diagram foreign-key edge stroke, in diagram pixels. */
export const ER_DIAGRAM_EDGE_STROKE_WIDTH = 1.5;

/** Sheet chart line/area series stroke, in chart pixels. */
export const SHEET_CHART_LINE_STROKE_WIDTH = 2;
