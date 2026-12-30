import type { Vec } from './model';
import { dist } from './path-ops-dist';

/** Ramer–Douglas–Peucker simplification of a polyline. */
export function simplifyPolyline(points: Vec[], tolerance: number): Vec[] {
  if (points.length < 3) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop() as [number, number];
    const a = points[start];
    const b = points[end];
    if (a === undefined || b === undefined) break;
    const len = dist(a, b) || 1;
    let maxD = 0;
    let maxI = -1;
    for (let i = start + 1; i < end; i++) {
      const p = points[i];
      if (p === undefined) continue;
      const d = Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x) / len;
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxI > 0 && maxD > tolerance) {
      keep[maxI] = true;
      stack.push([start, maxI], [maxI, end]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
