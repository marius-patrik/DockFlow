import type { Ring } from '@dockflow/lib/clipper-boolean';
import { flattenSubpath, nodeSubpaths, type Subpath, type Vec, type VectorNode } from './model';

/**
 * Planar geometry primitives for Live Paint / Shape Builder / Shaper
 * (parity §3): ring area and containment, segment intersection, gap
 * bridging and closed-ring extraction. Split out of live-paint.ts,
 * which re-exports the public helpers so its surface is unchanged;
 * dist/pointSegmentDistance/segmentsCross are shared internals.
 */

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export function ringArea(ring: Vec[] | Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as Vec | [number, number];
    const b = ring[(i + 1) % ring.length] as Vec | [number, number];
    const ax = Array.isArray(a) ? a[0] : a.x;
    const ay = Array.isArray(a) ? a[1] : a.y;
    const bx = Array.isArray(b) ? b[0] : b.x;
    const by = Array.isArray(b) ? b[1] : b.y;
    area += ax * by - bx * ay;
  }
  return area / 2;
}
export function pointInRing(point: Vec, ring: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a === undefined || b === undefined) continue;
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
/** Even-odd containment across a face's rings (outer + holes). */
export function pointInFace(point: Vec, rings: Vec[][]): boolean {
  return rings.filter((ring) => pointInRing(point, ring)).length % 2 === 1;
}
export function pointSegmentDistance(point: Vec, a: Vec, b: Vec): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t =
    len2 === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
  return { d: Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)), t };
}
export function segmentsCross(a: Vec, b: Vec, c: Vec, d: Vec): Vec | null {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const denom = r.x * s.y - r.y * s.x;
  if (Math.abs(denom) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / denom;
  const u = ((c.y - a.y) * r.x - (c.x - a.x) * r.y) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: a.x + r.x * t, y: a.y + r.y * t };
}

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

/** Closed rings of a node (gap-bridged), as Clipper operand rings. */
export function nodeFaceRings(node: VectorNode, gap = 0): Ring[] {
  return closeGaps(nodeSubpaths(node), gap)
    .filter((sp) => sp.closed)
    .map((sp) => flattenSubpath(sp).map((p) => [p.x, p.y] as [number, number]))
    .filter((ring) => ring.length >= 3 && Math.abs(ringArea(ring)) > 0.01);
}
