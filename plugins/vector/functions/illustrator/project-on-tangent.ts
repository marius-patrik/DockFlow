import type { TangentHint } from './drawing-finish';
import { dist } from './drawing-finish-dist';
import type { Vec } from './model';

/** Closest point on a tangent line to `point`, with its distance. */
export function projectOnTangent(
  hint: TangentHint,
  point: Vec,
): { point: Vec; distance: number; along: number } {
  const rel = { x: point.x - hint.anchor.x, y: point.y - hint.anchor.y };
  const along = rel.x * hint.direction.x + rel.y * hint.direction.y;
  const projected = {
    x: hint.anchor.x + hint.direction.x * along,
    y: hint.anchor.y + hint.direction.y * along,
  };
  return { point: projected, distance: dist(point, projected), along };
}
