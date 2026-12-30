/** Vertex paint + weight paint engine (slice 17, parity §6).
 * Vertex colours are the sculpt colour attribute (sculpt.colors) —
 * one attribute serves sculpt paint and vertex paint, as in
 * Blender. Vertex groups + weights + palettes live in mesh.paint.
 * Strokes reuse the sculpt dab pipeline (spacing resample, falloff
 * curves, mirror/radial/tile symmetry) and run server-side, so the
 * panel and MCP agents paint identically and deterministically.
 * The sculpt mask protects painting too (masked = locked surface). */

export { applyPaintOperator } from './paint/apply-paint-operator';
export { applyPaintStroke } from './paint/apply-paint-stroke';
export { applyVertexGroupOperator } from './paint/apply-vertex-group-operator';
export { blendChannel } from './paint/blend-channel';
export { defaultPaintBrush } from './paint/default-paint-brush';
export { gradientPaletteColor } from './paint/gradient-palette-color';
export { normalizePaintBrush } from './paint/normalize-paint-brush';
export { paintStatistics } from './paint/paint-statistics';
export type { VertexGroupOperator } from './paint/paint-statistics-types';
export { VERTEX_GROUP_OPERATORS } from './paint/paint-statistics-types';
export type {
  PaintBrush,
  PaintMode,
  PaintOperator,
} from './paint/paint-types';
export {
  DEFAULT_PALETTE,
  PAINT_BLEND_MODES,
  PAINT_OPERATORS,
  PAINT_TOOLS,
} from './paint/paint-types';
export { samplePaint } from './paint/sample-paint';
export { weightToColor } from './paint/weight-to-color';
