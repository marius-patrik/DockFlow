import type { StrokeStyle, Subpath, Vec } from './model';

/**
 * Stroke system completion (parity §9): dash alignment to corners and
 * path ends, preview bounds including stroke geometry, and full outline
 * expansion (dashes, arrowheads, variable width, align). Pure functions
 * shared by the panel, server procedures (auto-MCP) and tests.
 */

const dist = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y);
const lerp = (a: Vec, b: Vec, t: number): Vec => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** Flatten a subpath to a polyline (cubic segments sampled). */
export function flattenSubpath(sub: Subpath, steps = 16): Vec[] {
  const pts: Vec[] = [];
  const anchors = sub.anchors;
  const firstAnchor = anchors[0];
  if (!firstAnchor) return pts;
  pts.push(firstAnchor.point);
  const count = sub.closed ? anchors.length : anchors.length - 1;
  for (let i = 0; i < count; i++) {
    const a = anchors[i];
    const b = anchors[(i + 1) % anchors.length];
    if (a === undefined || b === undefined) continue;
    if (a.outHandle || b.inHandle) {
      const p0 = a.point;
      const p1 = a.outHandle ?? a.point;
      const p2 = b.inHandle ?? b.point;
      const p3 = b.point;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const u = 1 - t;
        pts.push({
          x: u ** 3 * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t ** 3 * p3.x,
          y: u ** 3 * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t ** 3 * p3.y,
        });
      }
    } else {
      pts.push(b.point);
    }
  }
  return pts;
}

export const polylineLength = (pts: Vec[], closed = false): number => {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    if (prev && cur) total += dist(prev, cur);
  }
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (closed && pts.length > 2 && first && last) total += dist(last, first);
  return total;
};

/**
 * Scale a dash pattern so an integer number of repeats fits `runLength`
 * exactly — a dash then starts and ends at both ends of the run.
 * Odd-length patterns are doubled first (SVG semantics).
 */
export function alignedDashPattern(dash: number[], runLength: number): number[] {
  const pattern = dash.filter((d) => d > 0);
  if (pattern.length === 0 || runLength <= 0) return [];
  const even = pattern.length % 2 === 1 ? [...pattern, ...pattern] : pattern;
  const period = even.reduce((sum, d) => sum + d, 0);
  if (period <= 0) return [];
  // Fit n dashes with n-1 gaps between them so a dash sits at both ends.
  const gap = even[even.length - 1] ?? 0;
  const repeats = Math.max(1, Math.round((runLength + gap) / period));
  const scale = runLength / (period * repeats - gap);
  return even.map((d) => d * scale);
}

/** Corner indices in a polyline: direction change above ~1 degree. */
export function cornerIndices(pts: Vec[], closed = false): number[] {
  const corners: number[] = [];
  const n = pts.length;
  const start = closed ? 0 : 1;
  const end = closed ? n : n - 1;
  for (let i = start; i < end; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i % n];
    const next = pts[(i + 1) % n];
    if (prev === undefined || cur === undefined || next === undefined) continue;
    const v1 = { x: cur.x - prev.x, y: cur.y - prev.y };
    const v2 = { x: next.x - cur.x, y: next.y - cur.y };
    const l1 = Math.hypot(v1.x, v1.y);
    const l2 = Math.hypot(v2.x, v2.y);
    if (l1 === 0 || l2 === 0) continue;
    const cos = (v1.x * v2.x + v1.y * v2.y) / (l1 * l2);
    if (cos < 0.99985) corners.push(i % n);
  }
  return corners;
}

/** Walk a polyline emitting visible dash runs for a pattern + offset. */
function walkDashes(pts: Vec[], pattern: number[], offset: number): Vec[][] {
  if (pattern.length === 0) return [pts];
  const even = pattern.length % 2 === 1 ? [...pattern, ...pattern] : pattern;
  const period = even.reduce((sum, d) => sum + d, 0);
  if (period <= 0) return [pts];
  let phase = ((offset % period) + period) % period;
  let index = 0;
  let segment = even[index] ?? 0;
  while (segment > 0 && phase >= segment) {
    phase -= segment;
    index = (index + 1) % even.length;
    segment = even[index] ?? 0;
  }
  let remaining = (even[index] ?? 0) - phase;
  let drawing = index % 2 === 0;
  const runs: Vec[][] = [];
  const firstPt = pts[0];
  let current: Vec[] = drawing && firstPt ? [firstPt] : [];
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    if (a === undefined || b === undefined) continue;
    let seg = dist(a, b);
    while (seg > remaining && remaining > 0) {
      const cut = lerp(a, b, remaining / seg);
      if (drawing) {
        current.push(cut);
        runs.push(current);
        current = [];
      } else {
        current = [cut];
      }
      seg -= remaining;
      a = cut;
      index = (index + 1) % even.length;
      remaining = even[index] ?? 0;
      drawing = index % 2 === 0;
    }
    remaining -= seg;
    if (drawing) current.push(b);
    if (remaining <= 0) {
      if (drawing && current.length > 1) runs.push(current);
      current = [];
      index = (index + 1) % even.length;
      remaining = even[index] ?? 0;
      drawing = index % 2 === 0;
      if (drawing) current = [b];
    }
  }
  if (drawing && current.length > 1) runs.push(current);
  return runs.filter((run) => run.length > 1);
}

/**
 * Visible dash runs for a polyline. Corners mode splits at corners and
 * endpoints, fitting an adjusted pattern into each straight run so dashes
 * land on every corner; none mode is the plain pattern + offset.
 */
export function dashRuns(pts: Vec[], closed: boolean, style: StrokeStyle): Vec[][] {
  if (pts.length < 2 || style.dash.length === 0) return pts.length > 1 ? [pts] : [];
  if (style.dashAlign !== 'corners') {
    const first = pts[0];
    const line = closed && first ? [...pts, first] : pts;
    return walkDashes(line, style.dash, style.dashOffset);
  }
  const corners = cornerIndices(pts, closed);
  const breaks = [...new Set([0, ...corners, pts.length - 1])].sort((a, b) => a - b);
  const runs: Vec[][] = [];
  for (let i = 1; i < breaks.length; i++) {
    const run = pts.slice(breaks[i - 1], (breaks[i] ?? 0) + 1);
    if (run.length < 2) continue;
    runs.push(...walkDashes(run, alignedDashPattern(style.dash, polylineLength(run)), 0));
  }
  if (closed && corners.length > 0) {
    const last = Math.max(...corners);
    const first = pts[0];
    const wrap = first ? [...pts.slice(last), first] : pts.slice(last);
    if (wrap.length > 1 && last !== 0) {
      runs.push(...walkDashes(wrap, alignedDashPattern(style.dash, polylineLength(wrap)), 0));
    }
  }
  return runs;
}

/** Arrowhead polygon at an endpoint, tip on the endpoint, pointing outward. */
export function arrowheadPolygon(
  tip: Vec,
  direction: Vec,
  style: StrokeStyle,
  which: 'start' | 'end',
): Vec[] {
  const kind = which === 'start' ? style.arrowStart : style.arrowEnd;
  if (kind === 'none') return [];
  const len = Math.hypot(direction.x, direction.y) || 1;
  const ux = direction.x / len;
  const uy = direction.y / len;
  const px = -uy;
  const py = ux;
  const size = Math.max(1, style.weight * 3 * (style.arrowScale || 1));
  const base = { x: tip.x - ux * size, y: tip.y - uy * size };
  const half = size / 2;
  if (kind === 'triangle') {
    return [
      tip,
      { x: base.x + px * half, y: base.y + py * half },
      { x: base.x - px * half, y: base.y - py * half },
    ];
  }
  if (kind === 'diamond') {
    const mid = { x: tip.x - ux * half, y: tip.y - uy * half };
    return [
      tip,
      { x: mid.x + px * half, y: mid.y + py * half },
      base,
      { x: mid.x - px * half, y: mid.y - py * half },
    ];
  }
  if (kind === 'bar') {
    const t = Math.max(0.5, style.weight / 2);
    return [
      { x: tip.x + px * half, y: tip.y + py * half },
      { x: tip.x - px * half, y: tip.y - py * half },
      { x: tip.x - ux * t - px * half, y: tip.y - uy * t - py * half },
      { x: tip.x - ux * t + px * half, y: tip.y - uy * t + py * half },
    ];
  }
  // circle
  const centre = { x: tip.x - ux * half, y: tip.y - uy * half };
  return Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    return { x: centre.x + Math.cos(angle) * half, y: centre.y + Math.sin(angle) * half };
  });
}

export interface StrokeBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Preview bounds: path bounds grown by everything the stroke paints —
 * weight (align-aware), miter spikes capped by miterLimit, caps,
 * arrowheads, width-profile maximum and brush width override.
 */
export function strokePreviewBounds(
  subpaths: Subpath[],
  style: StrokeStyle,
  brushWidth?: number | undefined,
): StrokeBounds | null {
  const all = subpaths.flatMap((sub) => flattenSubpath(sub));
  if (all.length === 0) return null;
  let minX = Math.min(...all.map((p) => p.x));
  let minY = Math.min(...all.map((p) => p.y));
  let maxX = Math.max(...all.map((p) => p.x));
  let maxY = Math.max(...all.map((p) => p.y));
  const profileMax = Math.max(0, ...(style.widthPoints ?? []).map((p) => p.width));
  const effective = Math.max(style.weight, profileMax, brushWidth ?? 0);
  const outward =
    style.align === 'inside' ? 0 : style.align === 'outside' ? effective : effective / 2;
  let grow = outward;
  if (style.join === 'miter')
    grow = Math.max(grow, Math.min(outward * style.miterLimit, outward * 4));
  if (style.cap !== 'butt') grow = Math.max(grow, outward + effective / 2);
  minX -= grow;
  minY -= grow;
  maxX += grow;
  maxY += grow;
  for (const sub of subpaths) {
    const pts = flattenSubpath(sub);
    if (pts.length < 2 || sub.closed) continue;
    const first = pts[0];
    const second = pts[1];
    const last = pts[pts.length - 1];
    const beforeLast = pts[pts.length - 2];
    if (!first || !second || !last || !beforeLast) continue;
    const arrows = [
      arrowheadPolygon(first, { x: first.x - second.x, y: first.y - second.y }, style, 'start'),
      arrowheadPolygon(last, { x: last.x - beforeLast.x, y: last.y - beforeLast.y }, style, 'end'),
    ];
    for (const poly of arrows) {
      for (const p of poly) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
  }
  const round3 = (v: number) => Math.round(v * 1000) / 1000;
  return {
    x: round3(minX),
    y: round3(minY),
    width: round3(maxX - minX),
    height: round3(maxY - minY),
  };
}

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
