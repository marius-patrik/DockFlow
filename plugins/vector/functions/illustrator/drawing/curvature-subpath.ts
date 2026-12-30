import { fitAnchors } from '../fit-anchors';
import type { Subpath, Vec } from '../model';

/** Curvature fit: smooth through every point except marked corners. */
export function curvatureSubpath(
  points: Vec[],
  cornerIndices: number[] = [],
  closed = false,
): Subpath {
  const corners = new Set(cornerIndices);
  const fitted = fitAnchors(points, closed);
  return {
    closed,
    anchors: fitted.map((a, i) => (corners.has(i) ? { point: a.point } : a)),
  };
}
