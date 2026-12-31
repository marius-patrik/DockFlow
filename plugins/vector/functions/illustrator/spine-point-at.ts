import { resamplePolygon } from './containers-resample-polygon';
import { type BlendSpec, flattenSubpath, nodeBounds, type Vec, type VectorNode } from './model';

/** Spine polyline points + tangent angle at parameter t. */
export function spinePointAt(
  spec: BlendSpec,
  first: VectorNode,
  second: VectorNode,
  t: number,
): { point: Vec; angle: number } {
  const centreOf = (node: VectorNode): Vec => {
    const b = nodeBounds(node);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const a = centreOf(first);
  const b = centreOf(second);
  const spine = spec.spine?.flatMap((sp) => flattenSubpath(sp, 24)) ?? [];
  const points = spine.length > 1 ? (spec.reverseSpine ? [...spine].reverse() : spine) : [a, b];
  const sampled = resamplePolygon(points, 101, false);
  const index = Math.min(100, Math.max(0, Math.round(t * 100)));
  const point = sampled[index] ?? a;
  const next = sampled[Math.min(100, index + 1)] ?? point;
  const prev = sampled[Math.max(0, index - 1)] ?? point;
  return { point, angle: Math.atan2(next.y - prev.y, next.x - prev.x) };
}
