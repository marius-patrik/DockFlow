/**
 * Stroke widths for KiCad SVG canvases, in each canvas's millimetre
 * coordinate space (footprint, symbol and schematic-symbol geometry
 * is plotted in mm). These are drawing geometry, not theme styling:
 * they scale with the plotted part, so they stay named constants
 * rather than CSS tokens.
 */

/** Footprint editor grid lines. */
export const KICAD_FOOTPRINT_GRID_STROKE_WIDTH_MM = 0.02;

/** Schematic symbol preview graphics (rect, circle, polyline, arc). */
export const KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM = 0.25;

/** Symbol editor grid lines. */
export const KICAD_SYMBOL_EDITOR_GRID_STROKE_WIDTH_MM = 0.03;

/** Symbol editor body graphics (rect, circle and polyline). */
export const KICAD_SYMBOL_GRAPHIC_STROKE_WIDTH_MM = 0.15;

/** Symbol editor pin lines and pin-style glyphs. */
export const KICAD_SYMBOL_PIN_STROKE_WIDTH_MM = 0.12;
