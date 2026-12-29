/**
 * Stroke widths for CAD SVG canvases, in each canvas's millimetre
 * coordinate space (the sketch viewBox is 120x90 mm; toolpath and
 * flat-pattern previews plot mm coordinates directly). These are
 * drawing geometry, not theme styling: they scale with the plotted
 * model, so they stay named constants rather than CSS tokens.
 */

/** Sketch entity outline (circle, line and arc profiles). */
export const CAD_SKETCH_ENTITY_STROKE_WIDTH_MM = 1.4;

/** CAM toolpath preview polyline. */
export const CAD_TOOLPATH_PREVIEW_STROKE_WIDTH_MM = 0.4;

/** Sheet-metal flat-pattern outline and bend lines. */
export const CAD_FLAT_PATTERN_STROKE_WIDTH_MM = 0.5;
