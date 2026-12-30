import type { Vec } from './model';

/** Offset a closed polygon outward (positive) along vertex bisectors. */
export function offsetPolygon(points: Vec[], offset: number): Vec[] {
  const n = points.length;
  if (n < 3) return points;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    area += a.x * b.y - b.x * a.y;
  }
  const sign = area >= 0 ? 1 : -1;
  return points.map((p, i) => {
    const prev = points[(i - 1 + n) % n] ?? p;
    const next = points[(i + 1) % n] ?? p;
    const edgeNormal = (a: Vec, b: Vec): Vec => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: (sign * dy) / len, y: (-sign * dx) / len };
    };
    const n1 = edgeNormal(prev, p);
    const n2 = edgeNormal(p, next);
    let mx = n1.x + n2.x;
    let my = n1.y + n2.y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-6) {
      mx = n2.x;
      my = n2.y;
    } else {
      mx /= mLen;
      my /= mLen;
    }
    const cosHalf = Math.max(0.2, mx * n2.x + my * n2.y);
    const dist = offset / cosHalf;
    return { x: p.x + mx * dist, y: p.y + my * dist };
  });
}
