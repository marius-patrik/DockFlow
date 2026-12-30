import type { Vec } from '../model';
import { clamp } from './clamp';
import { dist } from './dist';
import { lerp } from './lerp';

export const distanceToStroke = (point: Vec, stroke: Vec[]): number => {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < stroke.length - 1; i++) {
    const a = stroke[i];
    const b = stroke[i + 1];
    if (a === undefined || b === undefined) continue;
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = clamp(((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / len2, 0, 1);
    best = Math.min(best, dist(point, lerp(a, b, t)));
  }
  const onlyPoint = stroke[0];
  if (stroke.length === 1 && onlyPoint) best = dist(point, onlyPoint);
  return best;
};
