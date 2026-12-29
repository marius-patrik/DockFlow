/**
 * Stroke widths for the Illustrator canvas overlay, in screen pixels:
 * overlay geometry is positioned in screen space (document coordinates
 * scaled by the view), so these weights stay constant at any zoom.
 * They are canvas chrome geometry, not theme styling, so they stay
 * named constants rather than CSS tokens.
 */

/** Artboard bleed and safe-area guide rectangles. */
export const ILLUSTRATOR_ARTBOARD_GUIDE_STROKE_WIDTH = 0.75;

/** Ruler guides and the outline-preview paths. */
export const ILLUSTRATOR_THIN_OVERLAY_STROKE_WIDTH = 1;

/**
 * Standard overlay weight: mesh and gradient handles, live-paint and
 * simplify previews, shape widgets and the navigator view rectangle.
 */
export const ILLUSTRATOR_OVERLAY_STROKE_WIDTH = 1.5;

/** Hovered-anchor outline, emphasised over the standard overlay. */
export const ILLUSTRATOR_HOVER_ANCHOR_STROKE_WIDTH = 2;

/** Canvas grid lines: major lines at the thin weight, minor at half. */
export const ILLUSTRATOR_GRID_MAJOR_STROKE_WIDTH = 1;
export const ILLUSTRATOR_GRID_MINOR_STROKE_WIDTH = 0.5;

/** Segment with both ends selected, emphasised over the standard overlay. */
export const ILLUSTRATOR_SEGMENT_BOTH_ENDS_STROKE_WIDTH = 2.5;
