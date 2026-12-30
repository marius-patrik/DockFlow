import type { Vec } from '../../../functions/illustrator/model';
import { midpoint } from './midpoint';
import { vecAt } from './part-01-vec-at';

export function subdivide(triangles: Vec[], maxEdge: number): Vec[] {
  let current = triangles;
  for (let depth = 0; depth < 7; depth++) {
    const next: Vec[] = [];
    let split = false;
    for (let i = 0; i < current.length; i += 3) {
      const a = vecAt(current, i);
      const b = vecAt(current, i + 1);
      const c = vecAt(current, i + 2);
      const longest = Math.max(
        Math.hypot(a.x - b.x, a.y - b.y),
        Math.hypot(b.x - c.x, b.y - c.y),
        Math.hypot(c.x - a.x, c.y - a.y),
      );
      if (longest <= maxEdge || next.length > 120000) {
        next.push(a, b, c);
        continue;
      }
      split = true;
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    current = next;
    if (!split) break;
  }
  return current;
}
