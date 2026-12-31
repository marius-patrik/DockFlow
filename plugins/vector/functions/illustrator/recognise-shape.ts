import type { Vec } from './model';

/** Shaper recognition: rough freehand stroke → rect / ellipse / triangle / polygon. */
export function recogniseShape(points: Vec[]): {
  shape: 'rect' | 'ellipse' | 'polygon';
  sides: number;
} {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const h = Math.max(...ys) - Math.min(...ys) || 1;
  // Corner count: local turning-angle maxima on a strided resample.
  const stride = Math.max(1, Math.floor(points.length / 60));
  const sampled = points.filter((_, i) => i % stride === 0);
  let corners = 0;
  const k = 2;
  for (let i = 0; i < sampled.length; i++) {
    const prev = sampled[(i - k + sampled.length) % sampled.length];
    const cur = sampled[i];
    const next = sampled[(i + k) % sampled.length];
    if (prev === undefined || cur === undefined || next === undefined) continue;
    const v1 = { x: cur.x - prev.x, y: cur.y - prev.y };
    const v2 = { x: next.x - cur.x, y: next.y - cur.y };
    const len1 = Math.hypot(v1.x, v1.y) || 1;
    const len2 = Math.hypot(v2.x, v2.y) || 1;
    const cos = (v1.x * v2.x + v1.y * v2.y) / (len1 * len2);
    if (cos < 0.5) corners++;
  }
  corners = Math.min(corners, 12);
  // Fill ratio of the stroke's convex-ish hull area vs bounding box:
  // ellipse ≈ π/4 ≈ 0.785, rect ≈ 1, triangle ≈ 0.5.
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    area += a.x * b.y - b.x * a.y;
  }
  const ratio = Math.abs(area / 2) / (w * h);
  if (ratio < 0.62) return { shape: 'polygon', sides: 3 };
  if (ratio > 0.9) return { shape: 'rect', sides: 4 };
  if (corners >= 5 && ratio > 0.82) return { shape: 'polygon', sides: corners };
  return { shape: 'ellipse', sides: 0 };
}
