import { flattenSubpath, type Subpath } from '../model';

export function subpathLength(sp: Subpath): number {
  const pts = flattenSubpath(sp, 32);
  let total = 0;
  const segments = sp.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segments; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (a === undefined || b === undefined) continue;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}
