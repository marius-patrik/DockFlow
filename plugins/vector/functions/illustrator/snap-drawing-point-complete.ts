import { snapDrawingPoint } from './drawing';
import type { CompleteSnapResult } from './drawing-finish';
import { dist } from './drawing-finish-dist';
import type { Vec, VectorDocument } from './model';
import { pathIntersections } from './path-intersections';
import { projectOnTangent } from './project-on-tangent';
import { tangentHints } from './tangent-hints';

/**
 * Snap for every discrete-point drawing tool (Pen, Curvature, shapes,
 * line, type placement, scissors, anchor tools, Free Transform
 * handles, artboard corners): anchor > intersection > tangent >
 * glyph > grid > pixel, each toggle honoured independently.
 */
export function snapDrawingPointComplete(
  doc: VectorDocument,
  point: Vec,
  options: {
    tolerance?: number;
    snapToPoint?: boolean;
    snapToGrid?: boolean;
    gridSpacing?: number;
    snapToPixel?: boolean;
    snapToGlyph?: boolean;
    snapToIntersection?: boolean;
    snapToTangent?: boolean;
  } = {},
): CompleteSnapResult {
  const tolerance = options.tolerance ?? 6;
  const base = snapDrawingPoint(doc, point, {
    ...options,
    snapToPoint: options.snapToPoint !== false,
    snapToGrid: false,
    snapToPixel: false,
  });
  if (base.snappedTo === 'anchor') return base;
  if (options.snapToIntersection !== false) {
    const hits = pathIntersections(doc, point, tolerance).sort(
      (a, b) => dist(a.point, point) - dist(b.point, point),
    );
    if (hits[0]) return { point: hits[0].point, snappedTo: 'intersection' };
  }
  if (options.snapToTangent !== false) {
    let best: { point: Vec; distance: number } | null = null;
    for (const hint of tangentHints(doc)) {
      const projected = projectOnTangent(hint, point);
      if (projected.distance <= tolerance && Math.abs(projected.along) >= tolerance)
        if (!best || projected.distance < best.distance)
          best = { point: projected.point, distance: projected.distance };
    }
    if (best) return { point: best.point, snappedTo: 'tangent' };
  }
  if (base.snappedTo) return base;
  return snapDrawingPoint(doc, point, options);
}
