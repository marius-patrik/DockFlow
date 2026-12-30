import { fitAnchors } from '../fit-anchors';
import type { Subpath, Vec } from '../model';
import { simplifyPolyline } from '../simplify-polyline';
import { chaikin } from './chaikin';
import { defaultDrawingOptions } from './default-drawing-options';
import { dist } from './dist';
import type { DrawingOptions } from './drawing-types';
import { normalizeDrawingOptions } from './normalize-drawing-options';

/**
 * Pencil freehand: fidelity sets simplification tolerance, smoothness
 * Chaikin-rounds before refitting; closes when the stroke ends near
 * its start.
 */
export function pencilSubpath(
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  closeTolerance = 12,
): { subpath: Subpath; closed: boolean } {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const closed =
    points.length > 3 &&
    firstPoint !== undefined &&
    lastPoint !== undefined &&
    dist(firstPoint, lastPoint) <= closeTolerance;
  const raw = closed ? points.slice(0, -1) : points;
  const tolerance = Math.max(0.05, ((100 - opts.fidelity) / 100) * 8);
  let pts = simplifyPolyline(raw, tolerance);
  const rounds = Math.round(opts.smoothness / 34);
  for (let i = 0; i < rounds; i++) pts = chaikin(pts, closed);
  pts = simplifyPolyline(pts, tolerance / 2);
  if (pts.length < 2) pts = raw.slice(0, 2);
  return { subpath: { closed, anchors: fitAnchors(pts, closed) }, closed };
}
