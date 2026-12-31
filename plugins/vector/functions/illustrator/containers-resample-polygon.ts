import type { Vec } from './model';

export function resamplePolygon(points: Vec[], count: number, closed: boolean): Vec[] {
  if (points.length === 0) return Array.from({ length: count }, () => ({ x: 0, y: 0 }));
  const segments: { a: Vec; b: Vec; length: number }[] = [];
  const totalSegments = closed ? points.length : points.length - 1;
  let total = 0;
  for (let i = 0; i < totalSegments; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    segments.push({ a, b, length });
    total += length;
  }
  if (total === 0) return Array.from({ length: count }, () => points[0] ?? { x: 0, y: 0 });
  const result: Vec[] = [];
  for (let i = 0; i < count; i++) {
    let target = (i / (closed ? count : count - 1)) * total;
    let point = points[points.length - 1];
    if (point === undefined) continue;
    for (const segment of segments) {
      if (target <= segment.length) {
        const t = segment.length === 0 ? 0 : target / segment.length;
        point = {
          x: segment.a.x + (segment.b.x - segment.a.x) * t,
          y: segment.a.y + (segment.b.y - segment.a.y) * t,
        };
        break;
      }
      target -= segment.length;
    }
    result.push(point);
  }
  return result;
}
