/** Part 1 of 3 — split from ../webgpu-renderer.ts; entry re-exports all parts. */
import {
  colorToRgba01,
  paintColorAt,
  type Rgba01,
} from '../../functions/illustrator/appearance';
import {
  type EvaluatedNode,
  evaluateDocument,
  type MaskShape,
} from '../../functions/illustrator/evaluate';
import {
  type BlendMode,
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type StrokeStyle,
  type Vec,
  type VectorDocument,
} from '../../functions/illustrator/model';
import {
  displayRgbaForVectorBlack,
  type VectorBlackDisplay,
} from '../../functions/illustrator/resolve-vector-black-display';
import { dashRuns } from '../../functions/illustrator/stroke-system';
/** Index read with fallback: loop bounds guarantee presence, so this
 * file is clean under noUncheckedIndexedAccess. */
const at = <T>(values: readonly T[], index: number, fallback: T): T => values[index] ?? fallback;
const vecAt = (values: readonly Vec[], index: number): Vec => at(values, index, { x: 0, y: 0 });
const numAt = (values: readonly number[], index: number): number => at(values, index, 0);

export interface Vertex {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  a: number;
}
export interface VertexBatch {
  blendMode: BlendMode;
  vertices: Vertex[];
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}
export function signedArea(pts: Vec[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = vecAt(pts, i);
    const b = vecAt(pts, (i + 1) % pts.length);
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}
export function earClip(input: Vec[]): Vec[] {
  const pts = signedArea(input) < 0 ? [...input].reverse() : [...input];
  const triangles: Vec[] = [];
  const cross = (a: Vec, b: Vec, c: Vec) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const inside = (p: Vec, a: Vec, b: Vec, c: Vec) =>
    cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = pts.length * pts.length + 10;
  while (pts.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < pts.length; i++) {
      const a = vecAt(pts, (i + pts.length - 1) % pts.length);
      const b = vecAt(pts, i);
      const c = vecAt(pts, (i + 1) % pts.length);
      if (cross(a, b, c) <= 0) continue;
      if (pts.some((p) => p !== a && p !== b && p !== c && inside(p, a, b, c))) continue;
      triangles.push(a, b, c);
      pts.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (pts.length === 3) triangles.push(...pts);
  return triangles;
}
export const midpoint = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export function pointInRing(p: Vec, ring: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = vecAt(ring, i);
    const b = vecAt(ring, j);
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}
export function segmentsCross(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const cross = (p: Vec, q: Vec, r: Vec) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
/**
 * Triangulate a compound path's closed rings honouring the fill rule:
 * rings nested at odd depth are holes (even-odd), or opposite-winding
 * nested rings are holes (nonzero). Holes bridge into their outer ring.
 */
export function triangulateRings(rings: Vec[][], fillRule: 'nonzero' | 'evenodd'): Vec[] {
  const valid = rings.filter((r) => r.length >= 3);
  if (valid.length <= 1) return valid.flatMap((r) => earClip(r));
  const depth = valid.map(
    (ring, i) => valid.filter((other, j) => j !== i && pointInRing(vecAt(ring, 0), other)).length,
  );
  const isHole = valid.map((ring, i) => {
    if (numAt(depth, i) === 0) return false;
    if (fillRule === 'evenodd') return numAt(depth, i) % 2 === 1;
    // Nonzero: hole when its winding opposes the innermost containing ring.
    const ringFirst = ring[0];
    if (!ringFirst) return false;
    let parent = -1;
    valid.forEach((other, j) => {
      if (
        j !== i &&
        pointInRing(vecAt(ring, 0), other) &&
        (parent < 0 || numAt(depth, j) > numAt(depth, parent))
      ) {
        parent = j;
      }
    });
    return (
      parent >= 0 && Math.sign(signedArea(ring)) !== Math.sign(signedArea(at(valid, parent, [])))
    );
  });
  const triangles: Vec[] = [];
  valid.forEach((ring, i) => {
    if (at(isHole, i, false)) return;
    // Direct holes: contained by this ring, one depth deeper, no other
    // filled ring between.
    const holes = valid.filter(
      (other, j) =>
        at(isHole, j, false) &&
        numAt(depth, j) === numAt(depth, i) + 1 &&
        pointInRing(vecAt(other, 0), ring),
    );
    let merged = signedArea(ring) < 0 ? [...ring].reverse() : [...ring];
    for (const hole of holes) {
      const oriented = signedArea(hole) > 0 ? [...hole].reverse() : [...hole];
      const start = oriented.reduce((best, p, k) => (p.x > vecAt(oriented, best).x ? k : best), 0);
      const holePt = vecAt(oriented, start);
      // Nearest visible merged vertex (bridge must not cross any edge).
      let bridge = -1;
      let bridgeDist = Infinity;
      merged.forEach((p, k) => {
        const d = Math.hypot(p.x - holePt.x, p.y - holePt.y);
        if (d >= bridgeDist) return;
        const crosses = merged.some((q, m) =>
          segmentsCross(holePt, p, q, vecAt(merged, (m + 1) % merged.length)),
        );
        if (!crosses) {
          bridge = k;
          bridgeDist = d;
        }
      });
      if (bridge < 0) continue;
      const rotated = [...oriented.slice(start), ...oriented.slice(0, start)];
      merged = [
        ...merged.slice(0, bridge + 1),
        ...rotated,
        vecAt(rotated, 0),
        vecAt(merged, bridge),
        ...merged.slice(bridge + 1),
      ];
    }
    triangles.push(...earClip(merged));
  });
  return triangles;
}
export function subdivide(triangles: Vec[], maxEdge: number): Vec[] {
  let current = triangles;
  for (let depth = 0; depth < 7; depth++) {
    const next: Vec[] = [];
    let split = false;
    for (let i = 0; i < current.length; i += 3) {
      const a = vecAt(current, i);
      const b = vecAt(current, i + 1);
      const c = vecAt(current, i + 2);
      const longest = Math.max(
        Math.hypot(a.x - b.x, a.y - b.y),
        Math.hypot(b.x - c.x, b.y - c.y),
        Math.hypot(c.x - a.x, c.y - a.y),
      );
      if (longest <= maxEdge || next.length > 120000) {
        next.push(a, b, c);
        continue;
      }
      split = true;
      const ab = midpoint(a, b);
      const bc = midpoint(b, c);
      const ca = midpoint(c, a);
      next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    current = next;
    if (!split) break;
  }
  return current;
}

/** Split a polyline into dash sub-polylines (closed paths wrap the pattern). */
export function dashPolyline(pts: Vec[], closed: boolean, dash: number[], offset: number): Vec[][] {
  if (dash.length === 0 || pts.length < 2) return [pts];
  const pattern = dash.length % 2 === 1 ? [...dash, ...dash] : dash;
  const total = pattern.reduce((sum, v) => sum + Math.max(v, 0), 0);
  if (total <= 0) return [pts];
  let patternIndex = 0;
  let remaining = numAt(pattern, 0);
  let skip = ((offset % total) + total) % total;
  while (skip > 0) {
    const step = Math.min(skip, remaining);
    remaining -= step;
    skip -= step;
    if (remaining <= 0) {
      patternIndex = (patternIndex + 1) % pattern.length;
      remaining = numAt(pattern, patternIndex);
    }
  }
  const segments = closed ? pts.length : pts.length - 1;
  const runs: Vec[][] = [];
  let run: Vec[] | null = patternIndex % 2 === 0 ? [{ ...vecAt(pts, 0) }] : null;
  for (let i = 0; i < segments; i++) {
    let a = vecAt(pts, i);
    const b = vecAt(pts, (i + 1) % pts.length);
    let length = Math.hypot(b.x - a.x, b.y - a.y);
    while (length > 0) {
      const step = Math.min(length, remaining);
      const t = step / length;
      const next: Vec = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (run) run.push(next);
      length -= step;
      remaining -= step;
      a = next;
      if (remaining <= 0) {
        if (run && run.length > 1) runs.push(run);
        patternIndex = (patternIndex + 1) % pattern.length;
        remaining = numAt(pattern, patternIndex);
        run = patternIndex % 2 === 0 ? [{ ...a }] : null;
      }
    }
  }
  if (run && run.length > 1) runs.push(run);
  return runs;
}

export const unit = (dx: number, dy: number): Vec => {
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
};
/** Stroke outline polygons (triangulated by caller) for one subpath. */
export function strokePolygons(pts: Vec[], closed: boolean, style: StrokeStyle): Vec[][] {
  const polygons: Vec[][] = [];
  const weight = Math.max(style.weight, 0.01);
  const inwardSign = closed && signedArea(pts) < 0 ? -1 : 1;
  // Offsets along the left normal: [outer, inner] band edges.
  const band: [number, number] =
    style.align === 'center'
      ? [weight / 2, -weight / 2]
      : style.align === 'inside'
        ? [inwardSign * weight, 0]
        : [-inwardSign * weight, 0];
  const runs =
    style.dashAlign === 'corners' && style.dash.length > 0
      ? dashRuns(pts, closed, style)
      : dashPolyline(
          pts,
          closed && style.dash.length === 0 ? false : closed,
          style.dash,
          style.dashOffset,
        );
  const effectiveClosed = closed && style.dash.length === 0;
  for (const run of runs) {
    const count = effectiveClosed ? run.length : run.length - 1;
    for (let i = 0; i < count; i++) {
      const a = vecAt(run, i);
      const b = vecAt(run, (i + 1) % run.length);
      const dir = unit(b.x - a.x, b.y - a.y);
      const normal = { x: -dir.y, y: dir.x };
      polygons.push([
        { x: a.x + normal.x * band[0], y: a.y + normal.y * band[0] },
        { x: a.x + normal.x * band[1], y: a.y + normal.y * band[1] },
        { x: b.x + normal.x * band[1], y: b.y + normal.y * band[1] },
        { x: b.x + normal.x * band[0], y: b.y + normal.y * band[0] },
      ]);
    }
    // Joins.
    const joinCount = effectiveClosed ? run.length : run.length - 2;
    for (let j = 0; j < joinCount; j++) {
      const i = effectiveClosed ? j : j + 1;
      const prev = vecAt(run, (i + run.length - 1) % run.length);
      const vertex = vecAt(run, i);
      const next = vecAt(run, (i + 1) % run.length);
      const d1 = unit(vertex.x - prev.x, vertex.y - prev.y);
      const d2 = unit(next.x - vertex.x, next.y - vertex.y);
      const n1 = { x: -d1.y, y: d1.x };
      const n2 = { x: -d2.y, y: d2.x };
      for (const side of band) {
        if (side === 0) continue;
        const p1 = { x: vertex.x + n1.x * side, y: vertex.y + n1.y * side };
        const p2 = { x: vertex.x + n2.x * side, y: vertex.y + n2.y * side };
        if (style.join === 'round') {
          const fan: Vec[] = [{ ...vertex }];
          const a1 = Math.atan2(p1.y - vertex.y, p1.x - vertex.x);
          let delta = Math.atan2(p2.y - vertex.y, p2.x - vertex.x) - a1;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          const steps = Math.max(2, Math.ceil(Math.abs(delta) / (Math.PI / 8)));
          for (let s = 0; s <= steps; s++) {
            const angle = a1 + (delta * s) / steps;
            fan.push({
              x: vertex.x + Math.cos(angle) * Math.abs(side),
              y: vertex.y + Math.sin(angle) * Math.abs(side),
            });
          }
          polygons.push(fan);
        } else if (style.join === 'miter') {
          const miter = unit(n1.x + n2.x, n1.y + n2.y);
          const cosHalf = Math.max(miter.x * n1.x + miter.y * n1.y, 0.05);
          const miterLength = Math.abs(side) / cosHalf;
          if (miterLength <= style.miterLimit * weight) {
            polygons.push([
              p1,
              {
                x: vertex.x + miter.x * Math.sign(side) * miterLength,
                y: vertex.y + miter.y * Math.sign(side) * miterLength,
              },
              p2,
              { ...vertex },
            ]);
            continue;
          }
          polygons.push([p1, p2, { ...vertex }]);
        } else {
          polygons.push([p1, p2, { ...vertex }]);
        }
      }
    }
    // Caps on open ends.
    const runFirst = run[0];
    const runSecond = run[1];
    const runLast = run[run.length - 1];
    const runBeforeLast = run[run.length - 2];
    if (!effectiveClosed && runFirst && runSecond && runLast && runBeforeLast) {
      const ends: [Vec, Vec][] = [
        [vecAt(run, 0), unit(vecAt(run, 0).x - vecAt(run, 1).x, vecAt(run, 0).y - vecAt(run, 1).y)],
        [
          vecAt(run, run.length - 1),
          unit(
            vecAt(run, run.length - 1).x - vecAt(run, run.length - 2).x,
            vecAt(run, run.length - 1).y - vecAt(run, run.length - 2).y,
          ),
        ],
      ];
      for (const [end, outward] of ends) {
        const normal = { x: -outward.y, y: outward.x };
        if (style.cap === 'projecting') {
          const extend = weight / 2;
          polygons.push([
            { x: end.x + normal.x * band[0], y: end.y + normal.y * band[0] },
            { x: end.x + normal.x * band[1], y: end.y + normal.y * band[1] },
            {
              x: end.x + outward.x * extend + normal.x * band[1],
              y: end.y + outward.y * extend + normal.y * band[1],
            },
            {
              x: end.x + outward.x * extend + normal.x * band[0],
              y: end.y + outward.y * extend + normal.y * band[0],
            },
          ]);
        } else if (style.cap === 'round') {
          const fan: Vec[] = [{ ...end }];
          const radius = weight / 2;
          const startAngle = Math.atan2(normal.y, normal.x);
          for (let s = 0; s <= 8; s++) {
            const angle = startAngle - (Math.PI * s) / 8;
            fan.push({ x: end.x + Math.cos(angle) * radius, y: end.y + Math.sin(angle) * radius });
          }
          polygons.push(fan);
        }
      }
    }
  }
  // Arrowheads on the original open path ends.
  const ptsFirst = pts[0];
  const ptsSecond = pts[1];
  const ptsLast = pts[pts.length - 1];
  const ptsBeforeLast = pts[pts.length - 2];
  if (!closed && ptsFirst && ptsSecond && ptsLast && ptsBeforeLast) {
    const size = weight * 4 * Math.max(style.arrowScale, 0.1);
    const heads: [Vec, Vec, StrokeStyle['arrowStart']][] = [
      [
        vecAt(pts, 0),
        unit(vecAt(pts, 0).x - vecAt(pts, 1).x, vecAt(pts, 0).y - vecAt(pts, 1).y),
        style.arrowStart,
      ],
      [
        vecAt(pts, pts.length - 1),
        unit(
          vecAt(pts, pts.length - 1).x - vecAt(pts, pts.length - 2).x,
          vecAt(pts, pts.length - 1).y - vecAt(pts, pts.length - 2).y,
        ),
        style.arrowEnd,
      ],
    ];
    for (const [tip, outward, kind] of heads) {
      if (kind === 'none') continue;
      const normal = { x: -outward.y, y: outward.x };
      const at = (along: number, side: number): Vec => ({
        x: tip.x + outward.x * along + normal.x * side,
        y: tip.y + outward.y * along + normal.y * side,
      });
      if (kind === 'triangle')
        polygons.push([at(size * 0.6, 0), at(-size * 0.6, size / 2), at(-size * 0.6, -size / 2)]);
      else if (kind === 'diamond')
        polygons.push([at(size * 0.7, 0), at(0, size / 2), at(-size * 0.7, 0), at(0, -size / 2)]);
      else if (kind === 'bar')
        polygons.push([
          at(weight / 2, size / 2),
          at(weight / 2, -size / 2),
          at(-weight / 2, -size / 2),
          at(-weight / 2, size / 2),
        ]);
      else {
        const circle: Vec[] = [];
        for (let s = 0; s < 16; s++) {
          const angle = (s / 16) * Math.PI * 2;
          circle.push(at(Math.cos(angle) * size * 0.4, Math.sin(angle) * size * 0.4));
        }
        polygons.push(circle);
      }
    }
  }
  return polygons;
}

export interface ViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}
export function buildVertexBatches(
  doc: VectorDocument,
  selectedId: string | null,
  blackDisplay: VectorBlackDisplay = 'rich',
): VertexBatch[] {
  const batches: VertexBatch[] = [];
  let currentKey = '';
  const identity = new WeakMap<object, number>();
  let identityCounter = 0;
  const idOf = (value?: object) => {
    if (!value) return 0;
    let id = identity.get(value);
    if (!id) {
      identityCounter += 1;
      id = identityCounter;
      identity.set(value, id);
    }
    return id;
  };
  const push = (blendMode: BlendMode, p: Vec, colour: Rgba01, evaluated?: EvaluatedNode) => {
    const key = evaluated
      ? `${blendMode}|${idOf(evaluated.clipPolygons)}|${idOf(evaluated.maskShapes)}|${evaluated.maskInvert ? 'i' : ''}|${evaluated.maskClip ? 'k' : ''}`
      : blendMode;
    let batch = batches[batches.length - 1];
    if (!batch || key !== currentKey) {
      batch = {
        blendMode,
        vertices: [],
        clipPolygons: evaluated?.clipPolygons,
        maskShapes: evaluated?.maskShapes,
        maskInvert: evaluated?.maskInvert,
        maskClip: evaluated?.maskClip,
      };
      batches.push(batch);
      currentKey = key;
    }
    batch.vertices.push({ x: p.x, y: p.y, r: colour.r, g: colour.g, b: colour.b, a: colour.a });
  };
  for (const board of doc.artboards) {
    if (doc.transparencyGrid.show) {
      // Transparency checkerboard (Document Setup grid size/colours).
      const size = Math.max(4, doc.transparencyGrid.size);
      const light = colorToRgba01(doc.transparencyGrid.light);
      const dark = colorToRgba01(doc.transparencyGrid.dark);
      for (let y = board.y; y < board.y + board.height; y += size) {
        for (let x = board.x; x < board.x + board.width; x += size) {
          const checker =
            (Math.floor((x - board.x) / size) + Math.floor((y - board.y) / size)) % 2 === 0;
          const w = Math.min(size, board.x + board.width - x);
          const h = Math.min(size, board.y + board.height - y);
          const corners = [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h },
          ];
          for (const pt of earClip(corners)) push('normal', pt, checker ? light : dark);
        }
      }
    } else {
      const corners = [
        { x: board.x, y: board.y },
        { x: board.x + board.width, y: board.y },
        { x: board.x + board.width, y: board.y + board.height },
        { x: board.x, y: board.y + board.height },
      ];
      for (const pt of earClip(corners)) push('normal', pt, { r: 1, g: 1, b: 1, a: 1 });
    }
  }
  // Groups, symbols, brushes and width profiles arrive evaluated.
  for (const evaluated of evaluateDocument(doc)) {
    const node = evaluated.node;
    // Placed images draw as a DOM overlay in the panel (pixel artwork);
    // the GPU batch carries vector geometry only.
    if (node.kind === 'image') continue;
    const bounds = nodeBounds(node);
    const subpaths = nodeSubpaths(node);
    // Stack is stored top-first; paint bottom-to-top.
    for (const item of [...node.appearance.items].reverse()) {
      if (!item.visible || item.paint.type === 'none') continue;
      const opacity = node.appearance.opacity * item.opacity;
      if (item.kind === 'fill') {
        const rings = subpaths.filter((sp) => sp.closed).map((sp) => flattenSubpath(sp));
        const maxEdge =
          item.paint.type === 'pattern' ? 6 : item.paint.type === 'gradient' ? 18 : Infinity;
        const filled = triangulateRings(
          rings,
          node.kind === 'path' ? (node.fillRule ?? 'nonzero') : 'nonzero',
        );
        const triangles = maxEdge === Infinity ? filled : subdivide(filled, maxEdge);
        for (const pt of triangles) {
          push(
            item.blendMode,
            pt,
            displayRgbaForVectorBlack(
              paintColorAt(item.paint, pt, bounds, doc.swatches, opacity),
              blackDisplay,
            ),
            evaluated,
          );
        }
        continue;
      }
      for (const sp of subpaths) {
        const pts = flattenSubpath(sp);
        if (item.stroke) {
          for (const polygon of strokePolygons(pts, sp.closed, item.stroke)) {
            const triangles =
              item.paint.type === 'solid' ? earClip(polygon) : subdivide(earClip(polygon), 14);
            for (const pt of triangles) {
              // Gradient-on-stroke along/across: stroke-local coordinates
              // from the nearest centreline segment (parity §8).
              let context: { strokeU?: number; strokeV?: number } = {};
              if (
                item.paint.type === 'gradient' &&
                (item.paint.strokeMode === 'along' || item.paint.strokeMode === 'across') &&
                pts.length > 1
              ) {
                let best = { d: Number.POSITIVE_INFINITY, u: 0, side: 0 };
                let travelled = 0;
                const total =
                  pts.reduce(
                    (sum, q, i) =>
                      i === 0
                        ? sum
                        : sum + Math.hypot(q.x - vecAt(pts, i - 1).x, q.y - vecAt(pts, i - 1).y),
                    0,
                  ) || 1;
                for (let i = 0; i < pts.length - 1; i++) {
                  const a = vecAt(pts, i);
                  const b = vecAt(pts, i + 1);
                  const dx = b.x - a.x;
                  const dy = b.y - a.y;
                  const len = Math.hypot(dx, dy) || 1e-9;
                  const t = Math.min(
                    1,
                    Math.max(0, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / (len * len)),
                  );
                  const cx = a.x + dx * t;
                  const cy = a.y + dy * t;
                  const d = Math.hypot(pt.x - cx, pt.y - cy);
                  if (d < best.d)
                    best = {
                      d,
                      u: (travelled + len * t) / total,
                      side: Math.sign(dx * (pt.y - cy) - dy * (pt.x - cx)) || 1,
                    };
                  travelled += len;
                }
                context = {
                  strokeU: best.u,
                  strokeV: Math.min(
                    1,
                    Math.max(0, 0.5 + (best.side * best.d) / Math.max(item.stroke.weight, 1)),
                  ),
                };
              }
              push(
                item.blendMode,
                pt,
                displayRgbaForVectorBlack(
                  paintColorAt(item.paint, pt, bounds, doc.swatches, opacity, context),
                  blackDisplay,
                ),
                evaluated,
              );
            }
          }
        }
      }
    }
  }
  const selected = doc.nodes.find((n) => n.id === selectedId);
  if (selected) {
    for (const sp of nodeSubpaths(selected)) {
      for (const anchor of sp.anchors) {
        const size = 3;
        const square = [
          { x: anchor.point.x - size, y: anchor.point.y - size },
          { x: anchor.point.x + size, y: anchor.point.y - size },
          { x: anchor.point.x + size, y: anchor.point.y + size },
          { x: anchor.point.x - size, y: anchor.point.y + size },
        ];
        for (const pt of earClip(square)) push('normal', pt, { r: 0.1, g: 0.45, b: 1, a: 1 });
      }
    }
  }
  return batches.filter((b) => b.vertices.length > 0);
}
