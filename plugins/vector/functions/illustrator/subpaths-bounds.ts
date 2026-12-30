import type { EffectBounds } from './effects';
import { flattenSubpath, type Subpath } from './model';

export function subpathsBounds(subpaths: Subpath[]): EffectBounds {
  const pts = subpaths.flatMap((sp) => flattenSubpath(sp, 12));
  if (pts.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.max(Math.max(...xs) - x, 0.001),
    height: Math.max(Math.max(...ys) - y, 0.001),
  };
}
