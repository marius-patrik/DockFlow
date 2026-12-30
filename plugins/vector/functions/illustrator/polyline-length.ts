import type { Vec } from './model';
import { dist } from './stroke-system-dist';

export const polylineLength = (pts: Vec[], closed = false): number => {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    if (prev && cur) total += dist(prev, cur);
  }
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (closed && pts.length > 2 && first && last) total += dist(last, first);
  return total;
};
