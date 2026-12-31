import { dist } from './drawing-finish-dist';
import type { Subpath, Vec, WidthPoint } from './model';
import { widthProfileAt } from './width-profile-at';

/**
 * Exact outline of a variable-width stroke: offset both sides of the
 * centreline by half the local width (round caps via end fans). This
 * is the geometry the preview draws and the finished stroke commits
 * as its width profile, so preview and result match.
 */
export function variableWidthOutline(
  points: Vec[],
  profile: WidthPoint[],
  baseWidth: number,
): Subpath {
  if (points.length < 2) return { closed: true, anchors: points.map((point) => ({ point })) };
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const prevPoint = points[i - 1] ?? { x: 0, y: 0 };
    const curPoint = points[i] ?? prevPoint;
    lengths.push((lengths[i - 1] ?? 0) + dist(prevPoint, curPoint));
  }
  const total = lengths[lengths.length - 1] || 1;
  const left: Vec[] = [];
  const right: Vec[] = [];
  for (let i = 0; i < points.length; i++) {
    const cur = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    if (cur === undefined || prev === undefined || next === undefined) continue;
    const dir = { x: next.x - prev.x, y: next.y - prev.y };
    const len = Math.hypot(dir.x, dir.y) || 1;
    const normal = { x: -dir.y / len, y: dir.x / len };
    const half = widthProfileAt(profile, (lengths[i] ?? 0) / total, baseWidth) / 2;
    left.push({ x: cur.x + normal.x * half, y: cur.y + normal.y * half });
    right.push({ x: cur.x - normal.x * half, y: cur.y - normal.y * half });
  }
  const outline = [...left, ...right.reverse()];
  return { closed: true, anchors: outline.map((point) => ({ point })) };
}
