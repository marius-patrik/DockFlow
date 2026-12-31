import type { Vec } from '../../../functions/illustrator/model';
import { numAt } from './part-01-num-at';
import { vecAt } from './part-01-vec-at';

/** Split a polyline into dash sub-polylines (closed paths wrap the pattern). */
export function dashPolyline(pts: Vec[], closed: boolean, dash: number[], offset: number): Vec[][] {
  if (dash.length === 0 || pts.length < 2) return [pts];
  const pattern = dash.length % 2 === 1 ? [...dash, ...dash] : dash;
  const total = pattern.reduce((sum, v) => sum + Math.max(v, 0), 0);
  if (total <= 0) return [pts];
  let patternIndex = 0;
  let remaining = numAt(pattern, 0);
  let skip = ((offset % total) + total) % total;
  while (skip > 0) {
    const step = Math.min(skip, remaining);
    remaining -= step;
    skip -= step;
    if (remaining <= 0) {
      patternIndex = (patternIndex + 1) % pattern.length;
      remaining = numAt(pattern, patternIndex);
    }
  }
  const segments = closed ? pts.length : pts.length - 1;
  const runs: Vec[][] = [];
  let run: Vec[] | null = patternIndex % 2 === 0 ? [{ ...vecAt(pts, 0) }] : null;
  for (let i = 0; i < segments; i++) {
    let a = vecAt(pts, i);
    const b = vecAt(pts, (i + 1) % pts.length);
    let length = Math.hypot(b.x - a.x, b.y - a.y);
    while (length > 0) {
      const step = Math.min(length, remaining);
      const t = step / length;
      const next: Vec = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (run) run.push(next);
      length -= step;
      remaining -= step;
      a = next;
      if (remaining <= 0) {
        if (run && run.length > 1) runs.push(run);
        patternIndex = (patternIndex + 1) % pattern.length;
        remaining = numAt(pattern, patternIndex);
        run = patternIndex % 2 === 0 ? [{ ...a }] : null;
      }
    }
  }
  if (run && run.length > 1) runs.push(run);
  return runs;
}
