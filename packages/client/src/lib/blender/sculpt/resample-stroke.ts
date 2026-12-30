import type { SculptDab } from './sculpt-types';

/** Resample a stroke polyline into evenly spaced dabs. */
export function resampleStroke(points: SculptDab[], spacing: number): SculptDab[] {
  if (points.length === 0) return [];
  const step = Math.max(1e-6, spacing);
  const dabs: SculptDab[] = [points[0] as SculptDab];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as SculptDab;
    const b = points[i] as SculptDab;
    const length = Math.hypot(b.co[0] - a.co[0], b.co[1] - a.co[1], b.co[2] - a.co[2]);
    let travelled = step - carry;
    while (travelled <= length) {
      const t = length === 0 ? 0 : travelled / length;
      dabs.push({
        co: [
          a.co[0] + (b.co[0] - a.co[0]) * t,
          a.co[1] + (b.co[1] - a.co[1]) * t,
          a.co[2] + (b.co[2] - a.co[2]) * t,
        ],
        normal: b.normal,
        pressure: a.pressure + (b.pressure - a.pressure) * t,
        delta: b.delta,
      });
      travelled += step;
    }
    carry = length - (travelled - step);
  }
  const last = points[points.length - 1] as SculptDab;
  const tail = dabs[dabs.length - 1] as SculptDab;
  if (
    Math.hypot(last.co[0] - tail.co[0], last.co[1] - tail.co[1], last.co[2] - tail.co[2]) > 1e-9
  ) {
    dabs.push(last);
  }
  return dabs;
}
