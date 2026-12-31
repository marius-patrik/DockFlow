import type { Vec } from './model';
import type { Ring } from './pathfinder';

export function ringArea(ring: Vec[] | Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as Vec | [number, number];
    const b = ring[(i + 1) % ring.length] as Vec | [number, number];
    const ax = Array.isArray(a) ? a[0] : a.x;
    const ay = Array.isArray(a) ? a[1] : a.y;
    const bx = Array.isArray(b) ? b[0] : b.x;
    const by = Array.isArray(b) ? b[1] : b.y;
    area += ax * by - bx * ay;
  }
  return area / 2;
}
