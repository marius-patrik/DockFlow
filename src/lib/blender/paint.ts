/** Vertex paint + weight paint engine (slice 17, parity §6).
 * Vertex colours are the sculpt colour attribute (sculpt.colors) —
 * one attribute serves sculpt paint and vertex paint, as in
 * Blender. Vertex groups + weights + palettes live in mesh.paint.
 * Strokes reuse the sculpt dab pipeline (spacing resample, falloff
 * curves, mirror/radial/tile symmetry) and run server-side, so the
 * panel and MCP agents paint identically and deterministically.
 * The sculpt mask protects painting too (masked = locked surface). */

/** Split into declaration parts under ./paint/ so no single file is a god-file. */
export {
  PAINT_TOOLS,
  PAINT_BLEND_MODES,
  defaultPaintBrush,
  normalizePaintBrush,
  paintDataOf,
  blendChannel,
  weightToColor,
  DEFAULT_PALETTE,
  gradientPaletteColor,
  applyPaintStroke,
  PAINT_OPERATORS,
} from './paint/part-01';
export type {
  PaintMode,
  PaintTool,
  PaintBlendMode,
  PaintBrush,
  PaintOperator,
  PaintOperatorOptions,
} from './paint/part-01';
export {
  applyPaintOperator,
  VERTEX_GROUP_OPERATORS,
  applyVertexGroupOperator,
  samplePaint,
  paintStatistics,
} from './paint/part-02';
export type { VertexGroupOperator, PaintSample, PaintStatistics } from './paint/part-02';
