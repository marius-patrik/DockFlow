/**
 * WebGPU scene renderer (final architecture, Patrik 2026-12-27): flattened
 * fills triangulated by ear clipping (subdivided for gradient/pattern
 * paints, sampled per-vertex), strokes as offset quads with caps/joins/
 * dashes/arrowheads, appearance stack painted bottom-to-top in blend-mode
 * batches. Canvas2D fallback only when WebGPU is unavailable; it uses
 * native gradients/patterns/composite operations.
 */

export type { VertexBatch, ViewTransform } from './webgpu-renderer/part-01';
/** Split into declaration parts under ./webgpu-renderer/ so no single file is a god-file. */
export {
  buildVertexBatches,
  dashPolyline,
  strokePolygons,
  triangulateRings,
} from './webgpu-renderer/part-01';
export { IllustratorRenderer } from './webgpu-renderer/part-03';
