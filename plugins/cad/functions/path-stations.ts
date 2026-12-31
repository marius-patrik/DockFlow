import type { Vec3 } from './patterns';
import { add } from './patterns-add';
import { length } from './patterns-length';
import { scale } from './patterns-scale';
import { sub } from './patterns-sub';
import { unit } from './patterns-unit';
import { vec } from './patterns-vec';

/** Arc-length stations along a polyline: point + unit tangent per station. */
export function pathStations(
  path: Vec3[],
  count: number,
  spacingType: 'spacing' | 'extent',
  spacing: number,
  extent: number,
): Array<{ point: Vec3; tangent: Vec3; distance: number }> {
  const points = (Array.isArray(path) ? path : [])
    .slice(0, 1000)
    .map((p) => vec(p, [0, 0, 0]))
    .filter((p, i, all) => i === 0 || length(sub(p, all[i - 1] as Vec3)) > 1e-12);
  if (points.length < 2 || count < 1) return [];
  const segments: Array<{ from: Vec3; to: Vec3; len: number; start: number }> = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1] as Vec3;
    const to = points[i] as Vec3;
    const len = length(sub(to, from));
    segments.push({ from, to, len, start: total });
    total += len;
  }
  const step =
    spacingType === 'extent'
      ? count > 1
        ? Math.max(0, extent) / (count - 1)
        : 0
      : Math.max(0, spacing);
  const stations = [];
  for (let i = 0; i < count; i++) {
    const distance = Math.min(i * step, total);
    const seg = segments.find((s) => distance <= s.start + s.len) ?? segments[segments.length - 1];
    if (!seg) break;
    const t = seg.len > 0 ? (distance - seg.start) / seg.len : 0;
    stations.push({
      point: add(seg.from, scale(sub(seg.to, seg.from), t)),
      tangent: unit(sub(seg.to, seg.from), [1, 0, 0]),
      distance,
    });
  }
  return stations;
}
