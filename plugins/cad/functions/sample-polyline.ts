import { cleanPolyline } from './clean-polyline';
import { polylineLength } from './polyline-length';
import type { Vec3 } from './surfaces';
import { add } from './surfaces-add';
import { finite } from './surfaces-finite';
import { length } from './surfaces-length';
import { scale } from './surfaces-scale';
import { sub } from './surfaces-sub';

/** Point at normalised arc-length parameter t (0..1, clamped). */
export function samplePolyline(points: Vec3[], t: number): Vec3 {
  const clean = cleanPolyline(points);
  if (clean.length === 0) return [0, 0, 0];
  if (clean.length === 1) return clean[0] as Vec3;
  const total = polylineLength(clean);
  let remaining = Math.min(1, Math.max(0, finite(t, 0))) * total;
  for (let i = 1; i < clean.length; i++) {
    const from = clean[i - 1] as Vec3;
    const to = clean[i] as Vec3;
    const seg = length(sub(to, from));
    if (remaining <= seg || i === clean.length - 1) {
      return add(from, scale(sub(to, from), seg > 0 ? Math.min(1, remaining / seg) : 0));
    }
    remaining -= seg;
  }
  return clean[clean.length - 1] as Vec3;
}
