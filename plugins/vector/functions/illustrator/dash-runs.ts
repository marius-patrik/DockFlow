import { alignedDashPattern } from './aligned-dash-pattern';
import { cornerIndices } from './corner-indices';
import type { StrokeStyle, Vec } from './model';
import { polylineLength } from './polyline-length';
import { dist } from './stroke-system-dist';
import { lerp } from './stroke-system-lerp';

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
