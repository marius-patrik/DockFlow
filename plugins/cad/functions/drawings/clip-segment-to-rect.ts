import type { Segment, Vec2 } from './drawing-types';

export function clipSegmentToRect(segment: Segment, min: Vec2, max: Vec2): Segment | null {
  const [x1, y1] = segment.a;
  const [x2, y2] = segment.b;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const tests: Array<[number, number]> = [
    [-dx, x1 - min[0]],
    [dx, max[0] - x1],
    [-dy, y1 - min[1]],
    [dy, max[1] - y1],
  ];
  for (const [p, q] of tests) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return {
    ...segment,
    a: [x1 + dx * t0, y1 + dy * t0],
    b: [x1 + dx * t1, y1 + dy * t1],
  };
}
