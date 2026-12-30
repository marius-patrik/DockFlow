import { nodeBounds, nodeSubpaths, type Vec, type VectorDocument } from '../model';
import { dist } from './dist';
import type { SnapResult } from './stylus-types';

/** Snap a drawing point to anchors, glyph bounds, grid, or pixels. */
export function snapDrawingPoint(
  doc: VectorDocument,
  point: Vec,
  options: {
    tolerance?: number | undefined;
    snapToPoint?: boolean;
    snapToGrid?: boolean;
    gridSpacing?: number;
    snapToPixel?: boolean;
    snapToGlyph?: boolean;
  } = {},
): SnapResult {
  const tolerance = options.tolerance ?? 6;
  if (options.snapToPoint) {
    let best: Vec | null = null;
    let bestD = tolerance;
    for (const node of doc.nodes) {
      for (const sp of nodeSubpaths(node))
        for (const a of sp.anchors) {
          const d = dist(point, a.point);
          if (d < bestD) {
            bestD = d;
            best = a.point;
          }
        }
    }
    if (best) return { point: best, snappedTo: 'anchor' };
  }
  if (options.snapToGlyph) {
    for (const node of doc.nodes) {
      if (node.kind !== 'text') continue;
      const b = nodeBounds(node);
      const xs = [b.x, b.x + b.width / 2, b.x + b.width];
      const ys = [b.y, b.y + b.height];
      const x = xs.find((v) => Math.abs(v - point.x) <= tolerance);
      const y = ys.find((v) => Math.abs(v - point.y) <= tolerance);
      if (x !== undefined || y !== undefined)
        return { point: { x: x ?? point.x, y: y ?? point.y }, snappedTo: 'glyph' };
    }
  }
  if (options.snapToGrid && options.gridSpacing) {
    const g = options.gridSpacing;
    const snapped = { x: Math.round(point.x / g) * g, y: Math.round(point.y / g) * g };
    if (dist(point, snapped) <= tolerance) return { point: snapped, snappedTo: 'grid' };
  }
  if (options.snapToPixel) {
    const snapped = { x: Math.round(point.x), y: Math.round(point.y) };
    if (dist(point, snapped) <= tolerance) return { point: snapped, snappedTo: 'pixel' };
  }
  return { point, snappedTo: null };
}
