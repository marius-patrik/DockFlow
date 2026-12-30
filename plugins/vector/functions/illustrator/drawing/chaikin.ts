import type { Vec } from '../model';
import { lerp } from './lerp';

export const chaikin = (points: Vec[], closed: boolean): Vec[] => {
  if (points.length < 3) return points;
  const firstPoint = points[0];
  const out: Vec[] = closed || !firstPoint ? [] : [firstPoint];
  const n = points.length;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    out.push(lerp(a, b, 0.25), lerp(a, b, 0.75));
  }
  const lastPoint = points[n - 1];
  if (!closed && lastPoint) out.push(lastPoint);
  return out;
};
