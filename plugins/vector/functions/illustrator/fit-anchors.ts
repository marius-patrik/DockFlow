import type { Anchor, Vec } from './model';

/** Catmull-Rom → Bézier anchors through the given points. */
export function fitAnchors(points: Vec[], closed: boolean, straight = false): Anchor[] {
  if (straight || points.length < 3) return points.map((point) => ({ point }));
  const n = points.length;
  return points.map((point, i) => {
    const prev = points[(i - 1 + n) % n] ?? point;
    const next = points[(i + 1) % n] ?? point;
    if (!closed && (i === 0 || i === n - 1)) return { point };
    const dx = ((next.x - prev.x) / 6) * 1.5;
    const dy = ((next.y - prev.y) / 6) * 1.5;
    return {
      point,
      smooth: true,
      inHandle: { x: point.x - dx, y: point.y - dy },
      outHandle: { x: point.x + dx, y: point.y + dy },
    };
  });
}
