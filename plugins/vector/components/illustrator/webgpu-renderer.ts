/**
 * WebGPU scene renderer (final architecture, 2026-12-27): flattened
 * fills triangulated by ear clipping (subdivided for gradient/pattern
 * paints, sampled per-vertex), strokes as offset quads with caps/joins/
 * dashes/arrowheads, appearance stack painted bottom-to-top in blend-mode
 * batches. Canvas2D fallback only when WebGPU is unavailable; it uses
 * native gradients/patterns/composite operations.
 */

/** Split into declaration parts under ./webgpu-renderer/ so no single file is a god-file. */
export { dashPolyline } from './webgpu-renderer/dash-polyline';
export type { ViewTransform } from './webgpu-renderer/part-01';
export { IllustratorRenderer } from './webgpu-renderer/part-03';
export { strokePolygons } from './webgpu-renderer/stroke-polygons';
export { triangulateRings } from './webgpu-renderer/triangulate-rings';
