import type { Vec } from '../../../functions/illustrator/model';
import { vecAt } from './part-01-vec-at';
import { signedArea } from './signed-area';

export function earClip(input: Vec[]): Vec[] {
  const pts = signedArea(input) < 0 ? [...input].reverse() : [...input];
  const triangles: Vec[] = [];
  const cross = (a: Vec, b: Vec, c: Vec) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const inside = (p: Vec, a: Vec, b: Vec, c: Vec) =>
    cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = pts.length * pts.length + 10;
  while (pts.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < pts.length; i++) {
      const a = vecAt(pts, (i + pts.length - 1) % pts.length);
      const b = vecAt(pts, i);
      const c = vecAt(pts, (i + 1) % pts.length);
      if (cross(a, b, c) <= 0) continue;
      if (pts.some((p) => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      triangles.push(a, b, c);
      pts.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (pts.length === 3) triangles.push(...pts);
  return triangles;
}
