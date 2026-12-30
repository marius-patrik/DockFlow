import type { Track } from '../board';
import { samePoint } from './same-point';

export const collinear = (a: Track, b: Track) => {
  const shared = [a.start, a.end].find(
    (point) => samePoint(point, b.start) || samePoint(point, b.end),
  );
  if (!shared) return null;
  const aOther = samePoint(a.start, shared) ? a.end : a.start;
  const bOther = samePoint(b.start, shared) ? b.end : b.start;
  const cross =
    (shared[0] - aOther[0]) * (bOther[1] - shared[1]) -
    (shared[1] - aOther[1]) * (bOther[0] - shared[0]);
  const dot =
    (shared[0] - aOther[0]) * (bOther[0] - shared[0]) +
    (shared[1] - aOther[1]) * (bOther[1] - shared[1]);
  return Math.abs(cross) < 1e-6 && dot > 0 ? { start: aOther, end: bOther } : null;
};
