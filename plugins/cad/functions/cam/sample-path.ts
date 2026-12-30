import type { Pt } from './cam-catalogue';
import { pathLength } from './path-length';

/** Sample a polyline at arc-length positions (for tabs / trochoids). */
export function samplePath(
  points: Pt[],
  closed: boolean,
  step: number,
): Array<{ p: Pt; s: number; dir: Pt }> {
  const total = pathLength(points, closed);
  const samples: Array<{ p: Pt; s: number; dir: Pt }> = [];
  const count = closed ? points.length : points.length - 1;
  let travelled = 0;
  let nextAt = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (seg < 1e-9) continue;
    const dir: Pt = [(b[0] - a[0]) / seg, (b[1] - a[1]) / seg];
    while (nextAt <= travelled + seg && nextAt <= total) {
      const t = (nextAt - travelled) / seg;
      samples.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], s: nextAt, dir });
      nextAt += step;
    }
    travelled += seg;
  }
  if (!closed && points.length > 0) {
    const last = points[points.length - 1]!;
    const prev = points[points.length - 2] ?? last;
    const seg = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1;
    samples.push({
      p: last,
      s: total,
      dir: [(last[0] - prev[0]) / seg, (last[1] - prev[1]) / seg],
    });
  }
  return samples;
}
