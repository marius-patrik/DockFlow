import { pointSegmentDistance } from './point-segment-distance';
import type { InkPoint } from '@dockflow/plugin-slide/functions/slide-ink';

/** Ramer–Douglas–Peucker simplification; keeps pressure/time of kept points. */
export function simplifyInk(points: InkPoint[], epsilonIn = 0.01): InkPoint[] {
  if (points.length <= 2) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    let far = -1;
    let farDist = epsilonIn;
    for (let i = a + 1; i < b; i++) {
      const d = pointSegmentDistance(points[i]!, points[a]!, points[b]!);
      if (d > farDist) {
        farDist = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = true;
      stack.push([a, far], [far, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
