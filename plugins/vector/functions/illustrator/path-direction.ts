import { flattenSubpath, type Subpath } from './model';
import type { PathDirection } from './path-operations';
import type { Ring } from './pathfinder';

const ringArea = (ring: Ring): number => {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1 = 0, y1 = 0] = ring[i] ?? [];
    const [x2 = 0, y2 = 0] = ring[(i + 1) % ring.length] ?? [];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
};

export function pathDirection(subpaths: Subpath[]): PathDirection {
  const closed = subpaths.filter((sp) => sp.closed && sp.anchors.length >= 3);
  if (closed.length === 0) return 'open';
  const signs = closed.map((sp) => {
    const ring: Ring = flattenSubpath(sp).map((p) => [p.x, p.y]);
    return Math.sign(ringArea(ring));
  });
  // Screen coordinates (y down): positive signed area reads clockwise.
  if (signs.every((s) => s > 0)) return 'clockwise';
  if (signs.every((s) => s < 0)) return 'counter-clockwise';
  return 'mixed';
}
