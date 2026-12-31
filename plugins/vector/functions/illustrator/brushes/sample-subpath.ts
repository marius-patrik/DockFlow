import { flattenSubpath, type Subpath, type Vec } from '../model';
import type { PathSample } from './brush-types';
import { unit } from './unit';

/** Resample a subpath at roughly `step` point intervals. */
export function sampleSubpath(sp: Subpath, step = 4): PathSample[] {
  const pts = flattenSubpath(sp, 32);
  if (pts.length < 2) return [];
  const cumulative = [0];
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1] ?? { x: 0, y: 0 };
    const cur = pts[i] ?? prev;
    cumulative.push((cumulative[i - 1] ?? 0) + Math.hypot(cur.x - prev.x, cur.y - prev.y));
  }
  if (sp.closed) {
    const first = pts[0] ?? { x: 0, y: 0 };
    const last = pts[pts.length - 1] ?? first;
    cumulative.push(
      (cumulative[cumulative.length - 1] ?? 0) + Math.hypot(first.x - last.x, first.y - last.y),
    );
  }
  const total = cumulative[cumulative.length - 1] ?? 0;
  if (total <= 0) return [];
  const at = (distance: number): { point: Vec; tangent: Vec } => {
    const d = sp.closed
      ? ((distance % total) + total) % total
      : Math.min(Math.max(distance, 0), total);
    let i = 1;
    while (i < cumulative.length - 1 && (cumulative[i] ?? 0) < d) i++;
    const segLen = (cumulative[i] ?? 0) - (cumulative[i - 1] ?? 0) || 1;
    const t = (d - (cumulative[i - 1] ?? 0)) / segLen;
    const a = pts[i - 1] ?? pts[0] ?? { x: 0, y: 0 };
    const b = pts[i % pts.length] ?? a;
    return {
      point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
      tangent: unit({ x: b.x - a.x, y: b.y - a.y }),
    };
  };
  const count = Math.max(2, Math.min(2000, Math.ceil(total / Math.max(step, 0.5)) + 1));
  return Array.from({ length: count }, (_, i) => {
    const distance = (i / (count - 1)) * total;
    const { point, tangent } = at(distance);
    return {
      point,
      tangent,
      normal: { x: -tangent.y, y: tangent.x },
      distance,
      t: distance / total,
    };
  });
}
