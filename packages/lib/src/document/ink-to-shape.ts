import type { InkPoint, InkShapeResult, InkStroke } from '@dockflow/lib/document/draw';
import { dist } from '@dockflow/lib/document/draw-dist';
import { segmentDistance } from '@dockflow/lib/document/draw-segment-distance';

function simplify(points: InkPoint[], epsilon: number): InkPoint[] {
  if (points.length <= 2) return points;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return points;
  let maxDist = 0;
  let index = 0;
  points.forEach((p, i) => {
    const d = segmentDistance(p, first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  });
  if (maxDist <= epsilon) return [first, last];
  return [
    ...simplify(points.slice(0, index + 1), epsilon).slice(0, -1),
    ...simplify(points.slice(index), epsilon),
  ];
}

/** Classify selected ink as a shape and idealise its outline. */
export function inkToShape(strokes: InkStroke[]): InkShapeResult | null {
  const points = strokes.flatMap((s) => s.points);
  if (points.length < 2) return null;
  const bounds = {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
  const w = bounds.maxX - bounds.minX;
  const h = bounds.maxY - bounds.minY;
  const diag = Math.hypot(w, h) || 1;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  const closed = dist(first, last) < diag * 0.3;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  if (!closed) {
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const point = points[i];
      if (prev && point) length += dist(prev, point);
    }
    const straight = length / (dist(first, last) || 1) < 1.2;
    return straight
      ? { shape: 'line', bounds, points: [first, last] }
      : {
          shape: 'curve',
          bounds,
          points: simplify(points, diag * 0.03).map(({ x, y }) => ({ x, y })),
        };
  }
  const corners = simplify(points, diag * 0.06);
  const vertices = corners.length - 1; // last repeats first when closed
  if (vertices <= 3) {
    return {
      shape: 'triangle',
      bounds,
      points: [
        { x: cx, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.maxY },
        { x: cx, y: bounds.minY },
      ],
    };
  }
  if (vertices === 4) {
    // Diamond when vertices sit near edge midpoints, else rectangle.
    const nearMid = corners
      .slice(0, 4)
      .filter((p) => Math.abs(p.x - cx) < w * 0.22 || Math.abs(p.y - cy) < h * 0.22).length;
    if (nearMid >= 3) {
      return {
        shape: 'diamond',
        bounds,
        points: [
          { x: cx, y: bounds.minY },
          { x: bounds.maxX, y: cy },
          { x: cx, y: bounds.maxY },
          { x: bounds.minX, y: cy },
          { x: cx, y: bounds.minY },
        ],
      };
    }
    return {
      shape: 'rectangle',
      bounds,
      points: [
        { x: bounds.minX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.minY },
        { x: bounds.maxX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.maxY },
        { x: bounds.minX, y: bounds.minY },
      ],
    };
  }
  if (vertices === 5) {
    const pts = Array.from({ length: 6 }, (_, i) => {
      const a = -Math.PI / 2 + (i % 5) * ((2 * Math.PI) / 5);
      return { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) };
    });
    return { shape: 'pentagon', bounds, points: pts };
  }
  const pts = Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * 2 * Math.PI;
    return { x: cx + (w / 2) * Math.cos(a), y: cy + (h / 2) * Math.sin(a) };
  });
  return { shape: 'oval', bounds, points: pts };
}
