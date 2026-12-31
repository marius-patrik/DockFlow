import { dist } from './dist';
import { flattenSubpath, type Subpath, type Vec } from './model';
import { pointSegmentDistance } from './point-segment-distance';

/**
 * Bridge gaps up to `gap` points so paint stops at them: a nearly
 * closed subpath closes, and an open endpoint within `gap` of another
 * segment (or endpoint) extends to meet it. Returns new subpaths.
 */
export function closeGaps(subpaths: Subpath[], gap: number): Subpath[] {
  if (gap <= 0) return subpaths;
  const lines = subpaths.map((sp) => ({ closed: sp.closed, pts: flattenSubpath(sp) }));
  const segments: { a: Vec; b: Vec; owner: number }[] = [];
  lines.forEach((line, owner) => {
    for (let i = 0; i + 1 < line.pts.length; i++) {
      const a = line.pts[i];
      const b = line.pts[i + 1];
      if (a && b) segments.push({ a, b, owner });
    }
  });
  return lines.map((line, owner) => {
    const pts = [...line.pts];
    if (line.closed || pts.length < 2)
      return { closed: line.closed, anchors: pts.map((point) => ({ point })) };
    const firstPt = pts[0];
    const lastPt = pts[pts.length - 1];
    if (firstPt && lastPt && dist(firstPt, lastPt) <= gap)
      return { closed: true, anchors: pts.map((point) => ({ point })) };
    for (const end of [0, pts.length - 1]) {
      const p = pts[end];
      if (p === undefined) continue;
      let best: { d: number; at: Vec } | null = null;
      for (const { a, b, owner: segmentOwner } of segments) {
        if (segmentOwner === owner) continue;
        const { d, t } = pointSegmentDistance(p, a, b);
        if (d > 0.001 && d <= gap && (!best || d < best.d))
          best = { d, at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } };
      }
      if (best) {
        if (end === 0) pts.unshift(best.at);
        else pts.push(best.at);
      }
    }
    const closedFirst = pts[0];
    const closedLast = pts[pts.length - 1];
    const closed =
      closedFirst !== undefined &&
      closedLast !== undefined &&
      dist(closedFirst, closedLast) <= 0.001;
    return { closed, anchors: pts.map((point) => ({ point })) };
  });
}
