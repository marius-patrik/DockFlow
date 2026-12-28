import {
  colorToRgba01,
  paintBaseColor,
  paintColorAt,
  type Rgba01,
} from '@/lib/illustrator/appearance';
import { type EvaluatedNode, evaluateDocument, type MaskShape } from '@/lib/illustrator/evaluate';
import { gradientStopColor, gradientVector, sampleGradientAt } from '@/lib/illustrator/gradients';
import {
  type AppearanceItem,
  BLEND_MODES,
  type BlendMode,
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type StrokeStyle,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '@/lib/illustrator/model';
import { dashRuns } from '@/lib/illustrator/stroke-system';

/**
 * WebGPU scene renderer (final architecture, Patrik 2026-12-27): flattened
 * fills triangulated by ear clipping (subdivided for gradient/pattern
 * paints, sampled per-vertex), strokes as offset quads with caps/joins/
 * dashes/arrowheads, appearance stack painted bottom-to-top in blend-mode
 * batches. Canvas2D fallback only when WebGPU is unavailable; it uses
 * native gradients/patterns/composite operations.
 */
interface Vertex {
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
function signedArea(pts: Vec[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}
function earClip(input: Vec[]): Vec[] {
  const pts = signedArea(input) < 0 ? [...input].reverse() : [...input];
  const triangles: Vec[] = [];
  const cross = (a: Vec, b: Vec, c: Vec) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const inside = (p: Vec, a: Vec, b: Vec, c: Vec) =>
    cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = pts.length * pts.length + 10;
  while (pts.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length];
      const b = pts[i];
      const c = pts[(i + 1) % pts.length];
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
const midpoint = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function pointInRing(p: Vec, ring: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}
function segmentsCross(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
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
    (ring, i) => valid.filter((other, j) => j !== i && pointInRing(ring[0], other)).length,
  );
  const isHole = valid.map((ring, i) => {
    if (depth[i] === 0) return false;
    if (fillRule === 'evenodd') return depth[i] % 2 === 1;
    // Nonzero: hole when its winding opposes the innermost containing ring.
    let parent = -1;
    valid.forEach((other, j) => {
      if (j !== i && pointInRing(ring[0], other) && (parent < 0 || depth[j] > depth[parent])) {
        parent = j;
      }
    });
    return parent >= 0 && Math.sign(signedArea(ring)) !== Math.sign(signedArea(valid[parent]));
  });
  const triangles: Vec[] = [];
  valid.forEach((ring, i) => {
    if (isHole[i]) return;
    // Direct holes: contained by this ring, one depth deeper, no other
    // filled ring between.
    const holes = valid.filter(
      (other, j) => isHole[j] && depth[j] === depth[i] + 1 && pointInRing(other[0], ring),
    );
    let merged = signedArea(ring) < 0 ? [...ring].reverse() : [...ring];
    for (const hole of holes) {
      const oriented = signedArea(hole) > 0 ? [...hole].reverse() : [...hole];
      const start = oriented.reduce((best, p, k) => (p.x > oriented[best].x ? k : best), 0);
      const holePt = oriented[start];
      // Nearest visible merged vertex (bridge must not cross any edge).
      let bridge = -1;
      let bridgeDist = Infinity;
      merged.forEach((p, k) => {
        const d = Math.hypot(p.x - holePt.x, p.y - holePt.y);
        if (d >= bridgeDist) return;
        const crosses = merged.some((q, m) =>
          segmentsCross(holePt, p, q, merged[(m + 1) % merged.length]),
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
        rotated[0],
        merged[bridge],
        ...merged.slice(bridge + 1),
      ];
    }
    triangles.push(...earClip(merged));
  });
  return triangles;
}
function subdivide(triangles: Vec[], maxEdge: number): Vec[] {
  let current = triangles;
  for (let depth = 0; depth < 7; depth++) {
    const next: Vec[] = [];
    let split = false;
    for (let i = 0; i < current.length; i += 3) {
      const [a, b, c] = [current[i], current[i + 1], current[i + 2]];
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
  let remaining = pattern[0];
  let skip = ((offset % total) + total) % total;
  while (skip > 0) {
    const step = Math.min(skip, remaining);
    remaining -= step;
    skip -= step;
    if (remaining <= 0) {
      patternIndex = (patternIndex + 1) % pattern.length;
      remaining = pattern[patternIndex];
    }
  }
  const segments = closed ? pts.length : pts.length - 1;
  const runs: Vec[][] = [];
  let run: Vec[] | null = patternIndex % 2 === 0 ? [{ ...pts[0] }] : null;
  for (let i = 0; i < segments; i++) {
    let a = pts[i];
    const b = pts[(i + 1) % pts.length];
    let length = Math.hypot(b.x - a.x, b.y - a.y);
    while (length > 0) {
      const step = Math.min(length, remaining);
      const t = step / length;
      const next = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (run) run.push(next);
      length -= step;
      remaining -= step;
      a = next;
      if (remaining <= 0) {
        if (run && run.length > 1) runs.push(run);
        patternIndex = (patternIndex + 1) % pattern.length;
        remaining = pattern[patternIndex];
        run = patternIndex % 2 === 0 ? [{ ...a }] : null;
      }
    }
  }
  if (run && run.length > 1) runs.push(run);
  return runs;
}

const unit = (dx: number, dy: number): Vec => {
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
      const a = run[i];
      const b = run[(i + 1) % run.length];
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
      const prev = run[(i + run.length - 1) % run.length];
      const vertex = run[i];
      const next = run[(i + 1) % run.length];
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
    if (!effectiveClosed && run.length >= 2) {
      const ends: [Vec, Vec][] = [
        [run[0], unit(run[0].x - run[1].x, run[0].y - run[1].y)],
        [
          run[run.length - 1],
          unit(
            run[run.length - 1].x - run[run.length - 2].x,
            run[run.length - 1].y - run[run.length - 2].y,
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
  if (!closed && pts.length >= 2) {
    const size = weight * 4 * Math.max(style.arrowScale, 0.1);
    const heads: [Vec, Vec, StrokeStyle['arrowStart']][] = [
      [pts[0], unit(pts[0].x - pts[1].x, pts[0].y - pts[1].y), style.arrowStart],
      [
        pts[pts.length - 1],
        unit(
          pts[pts.length - 1].x - pts[pts.length - 2].x,
          pts[pts.length - 1].y - pts[pts.length - 2].y,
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
export function buildVertexBatches(doc: VectorDocument, selectedId: string | null): VertexBatch[] {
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
            paintColorAt(item.paint, pt, bounds, doc.swatches, opacity),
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
                      i === 0 ? sum : sum + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y),
                    0,
                  ) || 1;
                for (let i = 0; i < pts.length - 1; i++) {
                  const a = pts[i];
                  const b = pts[i + 1];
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
                paintColorAt(item.paint, pt, bounds, doc.swatches, opacity, context),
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
const SHADER = /* wgsl */ `
struct Uniforms {
  scale: f32, offsetX: f32, offsetY: f32, width: f32, height: f32,
  clipStart: f32, clipCount: f32, maskStart: f32, maskCount: f32,
  maskInvert: f32, maskClip: f32, pad: f32
}
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> edges: array<vec4f>;
@group(0) @binding(2) var<storage, read> edgeMeta: array<vec4f>;
struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) colour: vec4f,
  @location(1) docPos: vec2f
}
@vertex fn vs(@location(0) p: vec2f, @location(1) c: vec4f) -> VsOut {
  let x = ((p.x * u.scale + u.offsetX) / u.width) * 2.0 - 1.0;
  let y = 1.0 - ((p.y * u.scale + u.offsetY) / u.height) * 2.0;
  return VsOut(vec4f(x, y, 0.0, 1.0), c, p);
}
fn crosses(p: vec2f, e: vec4f) -> bool {
  // Ray casting: edge (e.xy)-(e.zw) crosses the +x ray from p.
  if ((e.y > p.y) == (e.w > p.y)) { return false; }
  let xInt = e.x + (p.y - e.y) / (e.w - e.y) * (e.z - e.x);
  return p.x < xInt;
}
@fragment fn fs(in: VsOut) -> @location(0) vec4f {
  var colour = in.colour;
  if (u.clipCount > 0.5) {
    var inside = false;
    let start = u32(u.clipStart);
    let count = u32(u.clipCount);
    for (var i = 0u; i < count; i++) {
      if (crosses(in.docPos, edges[start + i])) { inside = !inside; }
    }
    if (!inside) { discard; }
  }
  if (u.maskCount > 0.5) {
    var maskAlpha = 0.0;
    var insideShape = false;
    var currentShape = -1.0;
    var shapeLuminance = 0.0;
    var shapeOpacity = 0.0;
    var anyInside = false;
    let start = u32(u.maskStart);
    let count = u32(u.maskCount);
    for (var i = 0u; i < count; i++) {
      let meta = edgeMeta[start + i];
      if (meta.x != currentShape) {
        if (insideShape) {
          maskAlpha = max(maskAlpha, shapeLuminance * shapeOpacity);
          anyInside = true;
        }
        currentShape = meta.x;
        shapeLuminance = meta.y;
        shapeOpacity = meta.z;
        insideShape = false;
      }
      if (crosses(in.docPos, edges[start + i])) { insideShape = !insideShape; }
    }
    if (insideShape) {
      maskAlpha = max(maskAlpha, shapeLuminance * shapeOpacity);
      anyInside = true;
    }
    if (!anyInside && u.maskClip < 0.5 && u.maskInvert < 0.5) {
      maskAlpha = 1.0;
    }
    if (u.maskInvert > 0.5) { maskAlpha = 1.0 - maskAlpha; }
    colour.a *= maskAlpha;
    if (colour.a <= 0.001) { discard; }
  }
  return colour;
}
`;
/** WebGPU blend states per blend mode (overlay/hue-family approximate to
 * normal on GPU; Canvas2D fallback renders them exactly). */
function blendState(mode: BlendMode): GPUBlendState {
  switch (mode) {
    case 'multiply':
      return {
        color: { srcFactor: 'dst', dstFactor: 'one-minus-src-alpha', operation: 'add' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
      };
    case 'screen':
      return {
        color: { srcFactor: 'one', dstFactor: 'one-minus-src', operation: 'add' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
      };
    case 'darken':
      return {
        color: { srcFactor: 'one', dstFactor: 'one', operation: 'min' },
        alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' },
      };
    case 'lighten':
      return {
        color: { srcFactor: 'one', dstFactor: 'one', operation: 'max' },
        alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'max' },
      };
    default:
      return {
        color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
      };
  }
}
const COMPOSITE: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  darken: 'darken',
  multiply: 'multiply',
  'color-burn': 'color-burn',
  lighten: 'lighten',
  screen: 'screen',
  'color-dodge': 'color-dodge',
  overlay: 'overlay',
  'soft-light': 'soft-light',
  'hard-light': 'hard-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};
export class IllustratorRenderer {
  private device: GPUDevice | null = null;
  private context: GPUCanvasContext | null = null;
  private pipelines = new Map<BlendMode, GPURenderPipeline>();
  private uniformBuffer: GPUBuffer | null = null;
  private imageCache = new Map<string, HTMLImageElement>();
  readonly backend: 'webgpu' | 'canvas2d';
  private constructor(
    private canvas: HTMLCanvasElement,
    backend: 'webgpu' | 'canvas2d',
  ) {
    this.backend = backend;
  }
  static async create(canvas: HTMLCanvasElement): Promise<IllustratorRenderer> {
    const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
    if (gpu) {
      try {
        const adapter = await gpu.requestAdapter();
        if (adapter) {
          const renderer = new IllustratorRenderer(canvas, 'webgpu');
          renderer.device = await adapter.requestDevice();
          renderer.context = canvas.getContext('webgpu') as GPUCanvasContext;
          const format = gpu.getPreferredCanvasFormat();
          renderer.context.configure({
            device: renderer.device,
            format,
            alphaMode: 'premultiplied',
          });
          const module = renderer.device.createShaderModule({ code: SHADER });
          const modes: BlendMode[] = BLEND_MODES;
          for (const mode of modes) {
            renderer.pipelines.set(
              mode,
              renderer.device.createRenderPipeline({
                layout: 'auto',
                vertex: {
                  module,
                  entryPoint: 'vs',
                  buffers: [
                    {
                      arrayStride: 24,
                      attributes: [
                        { shaderLocation: 0, offset: 0, format: 'float32x2' },
                        { shaderLocation: 1, offset: 8, format: 'float32x4' },
                      ],
                    },
                  ],
                },
                fragment: {
                  module,
                  entryPoint: 'fs',
                  targets: [{ format, blend: blendState(mode) }],
                },
                primitive: { topology: 'triangle-list' },
              }),
            );
          }
          renderer.uniformBuffer = renderer.device.createBuffer({
            size: 32,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
          });
          return renderer;
        }
      } catch {
        /* fall through to Canvas2D */
      }
    }
    return new IllustratorRenderer(canvas, 'canvas2d');
  }
  draw(doc: VectorDocument, view: ViewTransform, selectedId: string | null): void {
    const { canvas } = this;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (this.backend === 'webgpu' && this.device && this.context) {
      const device = this.device;
      const batches = buildVertexBatches(doc, selectedId);
      // Clip/mask edges for the fragment shader, concatenated per batch.
      const edgeData: number[] = [];
      const metaData: number[] = [];
      const batchRanges = batches.map((batch) => {
        const clipStart = edgeData.length / 4;
        for (const polygon of batch.clipPolygons ?? []) {
          for (let i = 0; i < polygon.length; i++) {
            const a = polygon[i];
            const b = polygon[(i + 1) % polygon.length];
            edgeData.push(a.x, a.y, b.x, b.y);
            metaData.push(0, 0, 0, 0);
          }
        }
        const clipCount = edgeData.length / 4 - clipStart;
        const maskStart = edgeData.length / 4;
        (batch.maskShapes ?? []).forEach((shape, shapeIndex) => {
          for (let i = 0; i < shape.points.length; i++) {
            const a = shape.points[i];
            const b = shape.points[(i + 1) % shape.points.length];
            edgeData.push(a.x, a.y, b.x, b.y);
            metaData.push(shapeIndex, shape.luminance, shape.opacity, 0);
          }
        });
        const maskCount = edgeData.length / 4 - maskStart;
        return { clipStart, clipCount, maskStart, maskCount };
      });
      const storageBuffer = (values: number[]) => {
        const data = new Float32Array(values.length ? values : [0, 0, 0, 0]);
        const buffer = device.createBuffer({
          size: data.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(buffer, 0, data);
        return buffer;
      };
      const edgesBuffer = storageBuffer(edgeData);
      const metaBuffer = storageBuffer(metaData);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: this.context.getCurrentTexture().createView(),
            clearValue: { r: 0.16, g: 0.16, b: 0.17, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      const buffers: GPUBuffer[] = [edgesBuffer, metaBuffer];
      batches.forEach((batch, batchIndex) => {
        const pipeline = this.pipelines.get(batch.blendMode) ?? this.pipelines.get('normal');
        if (!pipeline) return;
        const data = new Float32Array(batch.vertices.length * 6);
        batch.vertices.forEach((v, i) => {
          data.set([v.x, v.y, v.r, v.g, v.b, v.a], i * 6);
        });
        const vertexBuffer = device.createBuffer({
          size: Math.max(24, data.byteLength),
          usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        buffers.push(vertexBuffer);
        device.queue.writeBuffer(vertexBuffer, 0, data);
        const range = batchRanges[batchIndex];
        const uniformBuffer = device.createBuffer({
          size: 48,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        buffers.push(uniformBuffer);
        device.queue.writeBuffer(
          uniformBuffer,
          0,
          new Float32Array([
            view.scale * dpr,
            view.offsetX * dpr,
            view.offsetY * dpr,
            width,
            height,
            range.clipStart,
            range.clipCount,
            range.maskStart,
            range.maskCount,
            batch.maskInvert ? 1 : 0,
            batch.maskClip ? 1 : 0,
            0,
          ]),
        );
        const bindGroup = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uniformBuffer } },
            { binding: 1, resource: { buffer: edgesBuffer } },
            { binding: 2, resource: { buffer: metaBuffer } },
          ],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.setVertexBuffer(0, vertexBuffer);
        pass.draw(batch.vertices.length);
      });
      pass.end();
      device.queue.submit([encoder.finish()]);
      for (const buffer of buffers) buffer.destroy();
      return;
    }
    this.drawCanvas2d(doc, view, dpr);
  }
  private canvasPaint(
    ctx: CanvasRenderingContext2D,
    doc: VectorDocument,
    node: VectorNode,
    item: AppearanceItem,
  ): string | CanvasGradient | CanvasPattern | null {
    const paint = item.paint;
    if (paint.type === 'none') return null;
    if (paint.type === 'solid') return paintBaseColor(paint, doc.swatches);
    const bounds = nodeBounds(node);
    if (paint.type === 'gradient') {
      if (paint.gradientType === 'freeform' || paint.gradientType === 'mesh') {
        // Canvas2D fallback: sampled centre colour (WebGPU path samples
        // per-vertex via paintColorAt, which handles freeform/mesh).
        const c = sampleGradientAt(
          paint,
          { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
          bounds,
          doc.swatches,
        );
        return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${c.a})`;
      }
      let gradient: CanvasGradient;
      if (paint.gradientType === 'linear') {
        const { start, end } = gradientVector(paint, bounds);
        gradient = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
      } else {
        const cx = bounds.x + (paint.vector ? paint.vector.x1 : 0.5) * bounds.width;
        const cy = bounds.y + (paint.vector ? paint.vector.y1 : 0.5) * bounds.height;
        const fx =
          bounds.x +
          (paint.focal ? paint.focal.x : paint.vector ? paint.vector.x1 : 0.5) * bounds.width;
        const fy =
          bounds.y +
          (paint.focal ? paint.focal.y : paint.vector ? paint.vector.y1 : 0.5) * bounds.height;
        gradient = ctx.createRadialGradient(
          fx,
          fy,
          0,
          cx,
          cy,
          Math.max(bounds.width, bounds.height) / 2,
        );
      }
      for (const stop of paint.stops) {
        const rgba = paintColorAt(
          { type: 'solid', color: gradientStopColor(stop, doc.swatches) },
          { x: 0, y: 0 },
          bounds,
          doc.swatches,
          stop.opacity,
        );
        gradient.addColorStop(
          Math.min(1, Math.max(0, stop.offset)),
          `rgba(${Math.round(rgba.r * 255)},${Math.round(rgba.g * 255)},${Math.round(rgba.b * 255)},${rgba.a})`,
        );
      }
      return gradient;
    }
    const tile = document.createElement('canvas');
    const size = Math.max(4, Math.round(paint.scale));
    tile.width = size;
    tile.height = size;
    const tileCtx = tile.getContext('2d');
    if (!tileCtx) return paint.foreground;
    if (paint.background) {
      tileCtx.fillStyle = paint.background;
      tileCtx.fillRect(0, 0, size, size);
    }
    tileCtx.fillStyle = paint.foreground;
    if (paint.motif === 'stripes') tileCtx.fillRect(0, 0, size / 2, size);
    else if (paint.motif === 'checker') {
      tileCtx.fillRect(0, 0, size / 2, size / 2);
      tileCtx.fillRect(size / 2, size / 2, size / 2, size / 2);
    } else if (paint.motif === 'dots') {
      tileCtx.beginPath();
      tileCtx.arc(size / 2, size / 2, size * 0.28, 0, Math.PI * 2);
      tileCtx.fill();
    } else {
      tileCtx.fillRect(0, 0, size * 0.12, size);
      tileCtx.fillRect(0, 0, size, size * 0.12);
      if (paint.motif === 'crosshatch') {
        tileCtx.strokeStyle = paint.foreground;
        tileCtx.lineWidth = size * 0.1;
        tileCtx.beginPath();
        tileCtx.moveTo(0, size);
        tileCtx.lineTo(size, 0);
        tileCtx.stroke();
      }
    }
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern && (paint.rotation || paint.offsetX || paint.offsetY)) {
      const rad = (paint.rotation * Math.PI) / 180;
      pattern.setTransform(
        new DOMMatrix([
          Math.cos(rad),
          Math.sin(rad),
          -Math.sin(rad),
          Math.cos(rad),
          paint.offsetX,
          paint.offsetY,
        ]),
      );
    }
    return pattern;
  }
  private drawCanvas2d(doc: VectorDocument, view: ViewTransform, dpr: number): void {
    const { canvas } = this;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#29292b';
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.translate(view.offsetX, view.offsetY);
    ctx.scale(view.scale, view.scale);
    for (const board of doc.artboards) {
      if (doc.transparencyGrid.show) {
        const size = Math.max(4, doc.transparencyGrid.size);
        for (let y = board.y; y < board.y + board.height; y += size) {
          for (let x = board.x; x < board.x + board.width; x += size) {
            const checker =
              (Math.floor((x - board.x) / size) + Math.floor((y - board.y) / size)) % 2 === 0;
            ctx.fillStyle = checker ? doc.transparencyGrid.light : doc.transparencyGrid.dark;
            ctx.fillRect(
              x,
              y,
              Math.min(size, board.x + board.width - x),
              Math.min(size, board.y + board.height - y),
            );
          }
        }
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(board.x, board.y, board.width, board.height);
      }
    }
    const tracePolygons = (polygons: Vec[][]) => {
      ctx.beginPath();
      for (const polygon of polygons) {
        polygon.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
      }
    };
    const drawEvaluated = (evaluated: EvaluatedNode, alphaScale: number) => {
      const node = evaluated.node;
      if (node.kind === 'image') {
        // Placed image pixels (Canvas2D path); the WebGPU path uses the
        // panel DOM overlay for the same nodes.
        const src = node.src;
        if (src) {
          let img = this.imageCache.get(node.id);
          if (!img || img.dataset.src !== src) {
            img = new Image();
            img.dataset.src = src;
            img.src = src;
            this.imageCache.set(node.id, img);
          }
          if (img.complete && img.naturalWidth > 0) {
            const crop = node.crop ?? { top: 0, right: 0, bottom: 0, left: 0 };
            ctx.save();
            ctx.globalAlpha = node.appearance.opacity * alphaScale;
            ctx.drawImage(
              img,
              crop.left * img.naturalWidth,
              crop.top * img.naturalHeight,
              img.naturalWidth * (1 - crop.left - crop.right),
              img.naturalHeight * (1 - crop.top - crop.bottom),
              node.x,
              node.y,
              node.width,
              node.height,
            );
            ctx.restore();
          }
        } else {
          ctx.save();
          ctx.strokeStyle = '#e8590c';
          ctx.strokeRect(node.x, node.y, node.width, node.height);
          ctx.restore();
        }
        return;
      }
      const subpaths = nodeSubpaths(node);
      for (const item of [...node.appearance.items].reverse()) {
        if (!item.visible || item.paint.type === 'none') continue;
        const paint = this.canvasPaint(ctx, doc, node, item);
        if (!paint) continue;
        ctx.save();
        if (evaluated.clipPolygons) {
          tracePolygons(evaluated.clipPolygons);
          ctx.clip('evenodd');
        }
        ctx.globalAlpha = node.appearance.opacity * item.opacity * alphaScale;
        ctx.globalCompositeOperation = COMPOSITE[item.blendMode];
        if (item.kind === 'fill') {
          ctx.beginPath();
          for (const sp of subpaths) {
            if (!sp.closed) continue;
            flattenSubpath(sp).forEach((pt, i) => {
              if (i === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.closePath();
          }
          ctx.fillStyle = paint;
          ctx.fill(node.kind === 'path' && node.fillRule === 'evenodd' ? 'evenodd' : 'nonzero');
        }
        for (const sp of subpaths) {
          const pts = flattenSubpath(sp);
          if (item.kind === 'stroke' && item.stroke) {
            const style = item.stroke;
            if (
              style.align === 'center' &&
              style.arrowStart === 'none' &&
              style.arrowEnd === 'none' &&
              !style.widthPoints?.length
            ) {
              ctx.beginPath();
              pts.forEach((pt, i) => {
                if (i === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
              });
              if (sp.closed) ctx.closePath();
              ctx.strokeStyle = paint;
              ctx.lineWidth = style.weight;
              ctx.lineCap = style.cap === 'projecting' ? 'square' : style.cap;
              ctx.lineJoin = style.join;
              ctx.miterLimit = style.miterLimit;
              ctx.setLineDash(style.dash);
              ctx.lineDashOffset = style.dashOffset;
              ctx.stroke();
              ctx.setLineDash([]);
            } else {
              ctx.fillStyle = paint;
              for (const polygon of strokePolygons(pts, sp.closed, style)) {
                ctx.beginPath();
                polygon.forEach((pt, i) => {
                  if (i === 0) ctx.moveTo(pt.x, pt.y);
                  else ctx.lineTo(pt.x, pt.y);
                });
                ctx.closePath();
                ctx.fill();
              }
            }
          }
        }
        ctx.restore();
      }
      if (node.kind === 'text' && !node.glyphSubpaths) {
        ctx.save();
        if (evaluated.clipPolygons) {
          tracePolygons(evaluated.clipPolygons);
          ctx.clip('evenodd');
        }
        ctx.globalAlpha = alphaScale;
        const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
        ctx.fillStyle = (fill && paintBaseColor(fill.paint, doc.swatches)) || '#000';
        ctx.font = `${node.fontSize}px sans-serif`;
        ctx.fillText(node.text, node.x, node.y);
        ctx.restore();
      }
    };
    for (const evaluated of evaluateDocument(doc)) {
      if (!evaluated.maskShapes || evaluated.maskShapes.length === 0) {
        drawEvaluated(evaluated, 1);
        continue;
      }
      // Opacity mask: one pass per mask shape, clipped to it, alpha by
      // luminance; invert draws the complement; unclipped masks leave
      // artwork outside the mask shapes fully visible.
      if (evaluated.maskInvert) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-100000, -100000, 200000, 200000);
        for (const shape of evaluated.maskShapes) {
          shape.points.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.closePath();
        }
        ctx.clip('evenodd');
        drawEvaluated(evaluated, 1);
        ctx.restore();
        for (const shape of evaluated.maskShapes) {
          ctx.save();
          tracePolygons([shape.points]);
          ctx.clip('evenodd');
          drawEvaluated(evaluated, Math.max(0, 1 - shape.luminance * shape.opacity));
          ctx.restore();
        }
      } else {
        if (!evaluated.maskClip) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(-100000, -100000, 200000, 200000);
          for (const shape of evaluated.maskShapes) {
            shape.points.forEach((pt, i) => {
              if (i === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.closePath();
          }
          ctx.clip('evenodd');
          drawEvaluated(evaluated, 1);
          ctx.restore();
        }
        for (const shape of evaluated.maskShapes) {
          ctx.save();
          tracePolygons([shape.points]);
          ctx.clip('evenodd');
          drawEvaluated(evaluated, shape.luminance * shape.opacity);
          ctx.restore();
        }
      }
    }
  }
}
