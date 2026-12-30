import { arrowheadPolygon } from './arrowhead-polygon';
import { dashRuns } from './dash-runs';
import { flattenSubpath } from './flatten-subpath';
import type { StrokeStyle, Subpath, Vec } from './model';
import { polylineLength } from './polyline-length';
import { dist } from './stroke-system-dist';

/** Offset polyline outline (one run) with cap/join geometry. */
function outlineRun(pts: Vec[], style: StrokeStyle, closed: boolean): Vec[] {
  const profile = style.widthPoints ?? [];
  const total = polylineLength(pts, closed) || 1;
  const widthAt = (travelled: number) => {
    if (profile.length === 0) return style.weight;
    const t = Math.min(1, travelled / total);
    const sorted = [...profile].sort((a, b) => a.position - b.position);
    const firstStop = sorted[0];
    const lastStop = sorted[sorted.length - 1];
    if (!firstStop || !lastStop) return style.weight;
    if (t <= firstStop.position) return firstStop.width;
    for (let i = 1; i < sorted.length; i++) {
      const stop = sorted[i];
      const prevStop = sorted[i - 1];
      if (!stop || !prevStop) continue;
      if (t <= stop.position) {
        const span = stop.position - prevStop.position || 1;
        const f = (t - prevStop.position) / span;
        return prevStop.width + (stop.width - prevStop.width) * f;
      }
    }
    return lastStop.width;
  };
  const shift = style.align === 'inside' ? -0.5 : style.align === 'outside' ? 0.5 : 0;
  const left: Vec[] = [];
  const right: Vec[] = [];
  let travelled = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const cur = pts[i];
    if (i > 0) {
      const prevPt = pts[i - 1];
      if (prevPt && cur) travelled += dist(prevPt, cur);
    }
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    if (cur === undefined || prev === undefined || next === undefined) continue;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len;
    const py = dx / len;
    const w = widthAt(travelled);
    const l = w * (0.5 + shift);
    const r = w * (0.5 - shift);
    left.push({ x: cur.x + px * l, y: cur.y + py * l });
    right.push({ x: cur.x - px * r, y: cur.y - py * r });
  }
  if (closed) return [...left, ...right.reverse()];
  const capPts = (end: Vec, dir: Vec, w: number): Vec[] => {
    if (style.cap === 'butt') return [];
    const len = Math.hypot(dir.x, dir.y) || 1;
    const ux = dir.x / len;
    const uy = dir.y / len;
    if (style.cap === 'projecting') {
      const px = -uy;
      const py = ux;
      const half = w / 2;
      return [
        { x: end.x + ux * half + px * half, y: end.y + uy * half + py * half },
        { x: end.x + ux * half - px * half, y: end.y + uy * half - py * half },
      ];
    }
    return Array.from({ length: 7 }, (_, i) => {
      const angle = Math.atan2(uy, ux) - Math.PI / 2 + (i / 6) * Math.PI;
      return { x: end.x + Math.cos(angle) * (w / 2), y: end.y + Math.sin(angle) * (w / 2) };
    });
  };
  const first = pts[0];
  const second = pts[1];
  const last = pts[n - 1];
  const beforeLast = pts[n - 2];
  if (!first || !second || !last || !beforeLast) return [...left, ...right.reverse()];
  const startDir = { x: first.x - second.x, y: first.y - second.y };
  const endDir = { x: last.x - beforeLast.x, y: last.y - beforeLast.y };
  return [
    ...capPts(first, startDir, widthAt(0)).reverse(),
    ...left,
    ...capPts(last, endDir, widthAt(total)),
    ...right.reverse(),
  ];
}

/**
 * Full outline expansion: dash runs (alignment honoured), arrowhead
 * polygons and variable-width outline as closed filled subpaths.
 */
export function outlineStrokeFull(subpaths: Subpath[], style: StrokeStyle): Subpath[] {
  const out: Subpath[] = [];
  const toSub = (pts: Vec[]): Subpath => ({
    closed: true,
    anchors: pts.map((point) => ({ point })),
  });
  for (const sub of subpaths) {
    const pts = flattenSubpath(sub);
    if (pts.length < 2) continue;
    for (const run of dashRuns(pts, sub.closed, style)) {
      if (run.length > 1)
        out.push(toSub(outlineRun(run, style, sub.closed && style.dash.length === 0)));
    }
    const first = pts[0];
    const second = pts[1];
    const last = pts[pts.length - 1];
    const beforeLast = pts[pts.length - 2];
    if (!sub.closed && first && second && last && beforeLast) {
      const start = arrowheadPolygon(
        first,
        { x: first.x - second.x, y: first.y - second.y },
        style,
        'start',
      );
      const end = arrowheadPolygon(
        last,
        { x: last.x - beforeLast.x, y: last.y - beforeLast.y },
        style,
        'end',
      );
      if (start.length) out.push(toSub(start));
      if (end.length) out.push(toSub(end));
    }
  }
  return out;
}
