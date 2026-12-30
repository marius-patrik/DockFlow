import { clamp, type SculptDab } from './sculpt-types';

/** Exponential stroke stabilizer: each sample chases the raw
 * input, lagging by `stabilizer` (0 = raw, 1 = heavy lag). The
 * final sample is kept exact so strokes end where the pen lifts. */
export function stabilizeStroke(points: SculptDab[], stabilizer: number): SculptDab[] {
  const lag = clamp(stabilizer, 0, 1) * 0.9;
  if (lag <= 0 || points.length < 2) return points;
  const out: SculptDab[] = [];
  let current = points[0] as SculptDab;
  for (const point of points) {
    current = {
      ...point,
      co: [
        current.co[0] + (point.co[0] - current.co[0]) * (1 - lag),
        current.co[1] + (point.co[1] - current.co[1]) * (1 - lag),
        current.co[2] + (point.co[2] - current.co[2]) * (1 - lag),
      ],
    };
    out.push(current);
  }
  out[out.length - 1] = points[points.length - 1] as SculptDab;
  return out;
}
