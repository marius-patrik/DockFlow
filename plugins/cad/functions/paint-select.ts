import type { CadProjectedEntity } from './viewport-interaction';
import { mergeSelection } from './viewport-interaction-merge-selection';

function distanceToSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function paintSelect(
  entities: CadProjectedEntity[],
  stroke: Array<{ x: number; y: number }>,
  radius: number,
  current: string[] = [],
  mode: 'replace' | 'add' | 'remove' = 'add',
): string[] {
  if (stroke.length === 0 || radius < 0) return mergeSelection(current, [], mode);
  const hit = entities
    .filter((entity) =>
      stroke.length === 1
        ? Math.hypot(entity.x - (stroke[0]?.x ?? 0), entity.y - (stroke[0]?.y ?? 0)) <= radius
        : stroke.some(
            (point, i) =>
              i > 0 &&
              distanceToSegment(entity, stroke[i - 1] as { x: number; y: number }, point) <= radius,
          ),
    )
    .map((entity) => entity.id);
  return mergeSelection(current, hit, mode);
}
