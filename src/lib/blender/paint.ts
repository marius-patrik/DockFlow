/** Vertex paint + weight paint engine (slice 17, parity §6).
 * Vertex colours are the sculpt colour attribute (sculpt.colors) —
 * one attribute serves sculpt paint and vertex paint, as in
 * Blender. Vertex groups + weights + palettes live in mesh.paint.
 * Strokes reuse the sculpt dab pipeline (spacing resample, falloff
 * curves, mirror/radial/tile symmetry) and run server-side, so the
 * panel and MCP agents paint identically and deterministically.
 * The sculpt mask protects painting too (masked = locked surface). */

export type {
  PaintBlendMode,
  PaintBrush,
  PaintMode,
  PaintOperator,
  PaintOperatorOptions,
  PaintTool,
} from './paint/part-01';
/** Split into declaration parts under ./paint/ so no single file is a god-file. */
export {
  applyPaintStroke,
  blendChannel,
  DEFAULT_PALETTE,
  defaultPaintBrush,
  gradientPaletteColor,
  normalizePaintBrush,
  PAINT_BLEND_MODES,
  PAINT_OPERATORS,
  PAINT_TOOLS,
  paintDataOf,
  weightToColor,
} from './paint/part-01';
export type { PaintSample, PaintStatistics, VertexGroupOperator } from './paint/part-02';
export {
  applyPaintOperator,
  applyVertexGroupOperator,
  paintStatistics,
  samplePaint,
  VERTEX_GROUP_OPERATORS,
} from './paint/part-02';
