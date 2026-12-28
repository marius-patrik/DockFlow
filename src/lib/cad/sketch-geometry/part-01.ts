/** Part 1 of 2 — split from ../sketch-geometry.ts; entry re-exports all parts. */
import type { CadSketchEntity } from '../../cad-types';

export type SketchPoint = [number, number];

export const line = (a: SketchPoint, b: SketchPoint): CadSketchEntity => ({
  type: 'line',
  x1: a[0],
  y1: a[1],
  x2: b[0],
  y2: b[1],
});
export const sub = (a: SketchPoint, b: SketchPoint): SketchPoint => [a[0] - b[0], a[1] - b[1]];
export const add = (a: SketchPoint, b: SketchPoint): SketchPoint => [a[0] + b[0], a[1] + b[1]];
export const scalePt = (a: SketchPoint, k: number): SketchPoint => [a[0] * k, a[1] * k];
export const len = (a: SketchPoint) => Math.hypot(a[0], a[1]);
export const unit = (a: SketchPoint): SketchPoint => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l];
};
export const perp = (a: SketchPoint): SketchPoint => [-a[1], a[0]];
export const dot = (a: SketchPoint, b: SketchPoint) => a[0] * b[0] + a[1] * b[1];
export const cross = (a: SketchPoint, b: SketchPoint) => a[0] * b[1] - a[1] * b[0];
export const dist = (a: SketchPoint, b: SketchPoint) => len(sub(a, b));
export const rotatePt = (p: SketchPoint, centre: SketchPoint, deg: number): SketchPoint => {
  const r = (deg * Math.PI) / 180;
  const d = sub(p, centre);
  return add(centre, [
    d[0] * Math.cos(r) - d[1] * Math.sin(r),
    d[0] * Math.sin(r) + d[1] * Math.cos(r),
  ]);
};

export function entityEndpoints(e: CadSketchEntity): SketchPoint[] {
  if (e.type === 'circle') return [];
  return [
    [e.x1, e.y1],
    [e.x2, e.y2],
  ];
}
export function entityMidpoint(e: CadSketchEntity): SketchPoint {
  if (e.type === 'circle') return [e.cx, e.cy];
  if (e.type === 'arc') return [e.xm, e.ym];
  return [(e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2];
}
export function entityLength(e: CadSketchEntity): number {
  if (e.type === 'circle') return 2 * Math.PI * e.r;
  if (e.type === 'line') return dist([e.x1, e.y1], [e.x2, e.y2]);
  const c = circleThrough([e.x1, e.y1], [e.xm, e.ym], [e.x2, e.y2]);
  if (!c) return dist([e.x1, e.y1], [e.xm, e.ym]) + dist([e.xm, e.ym], [e.x2, e.y2]);
  const a = (p: SketchPoint) => Math.atan2(p[1] - c.cy, p[0] - c.cx);
  let sweep = Math.abs(a([e.x2, e.y2]) - a([e.x1, e.y1]));
  const midSweep = Math.abs(a([e.xm, e.ym]) - a([e.x1, e.y1]));
  if (midSweep > sweep) sweep = 2 * Math.PI - sweep;
  return c.r * sweep;
}

/** Circle through three points; null when collinear. */
export function circleThrough(
  a: SketchPoint,
  b: SketchPoint,
  c: SketchPoint,
): { cx: number; cy: number; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const sq = (p: SketchPoint) => p[0] * p[0] + p[1] * p[1];
  const cx = (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d;
  const cy = (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d;
  return { cx, cy, r: dist([cx, cy], a) };
}

/** Signed sweep a0→a1 that passes through am. */
export function arcSweep(a0: number, am: number, a1: number): number {
  const norm = (x: number) => {
    let v = x % (2 * Math.PI);
    if (v > Math.PI) v -= 2 * Math.PI;
    if (v < -Math.PI) v += 2 * Math.PI;
    return v;
  };
  let sweep = norm(a1 - a0);
  const mid = norm(am - a0);
  const passes =
    sweep === 0 ||
    (Math.sign(mid) === Math.sign(sweep) && Math.abs(mid) <= Math.abs(sweep) + 1e-9) ||
    Math.abs(Math.abs(sweep) - Math.PI) < 1e-9;
  if (!passes) sweep = sweep > 0 ? sweep - 2 * Math.PI : sweep + 2 * Math.PI;
  // Semicircle: direction decided by which side the mid point is on
  if (Math.abs(Math.abs(sweep) - Math.PI) < 1e-9 && Math.sign(mid) !== 0) {
    sweep = Math.sign(mid) * Math.PI;
    if (Math.abs(mid) > Math.PI / 2 && Math.sign(norm(am - a0)) !== Math.sign(sweep))
      sweep = -sweep;
  }
  return sweep;
}

// --- Builders -------------------------------------------------------

export const buildLineChain = (points: SketchPoint[], close = false): CadSketchEntity[] => {
  const pts = close && points.length > 2 ? [...points, points[0] as SketchPoint] : points;
  return pts.slice(1).map((p, i) => line(pts[i] as SketchPoint, p));
};

export function buildRectangle(
  mode: 'corner' | 'centre' | 'three-point',
  a: SketchPoint,
  b: SketchPoint,
  c?: SketchPoint,
): CadSketchEntity[] {
  if (mode === 'corner') {
    return buildLineChain([a, [b[0], a[1]], b, [a[0], b[1]]], true);
  }
  if (mode === 'centre') {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    return buildLineChain(
      [
        [a[0] - dx, a[1] - dy],
        [a[0] + dx, a[1] - dy],
        [a[0] + dx, a[1] + dy],
        [a[0] - dx, a[1] + dy],
      ],
      true,
    );
  }
  // three-point: a→b is one edge, c sets the adjacent edge direction/depth
  const edge = sub(b, a);
  const depth = c ? dot(sub(c, a), unit(perp(edge))) : len(edge);
  const off = scalePt(unit(perp(edge)), depth);
  return buildLineChain([a, b, add(b, off), add(a, off)], true);
}

export function buildCircle(
  mode: 'centre-diameter' | 'two-point' | 'three-point',
  a: SketchPoint,
  b: SketchPoint,
  c?: SketchPoint,
): CadSketchEntity[] {
  if (mode === 'centre-diameter')
    return [{ type: 'circle', cx: a[0], cy: a[1], r: dist(a, b) / 2 }];
  if (mode === 'two-point') {
    const mid: SketchPoint = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return [{ type: 'circle', cx: mid[0], cy: mid[1], r: dist(a, b) / 2 }];
  }
  const circ = c ? circleThrough(a, b, c) : null;
  return circ ? [{ type: 'circle', ...circ }] : [];
}

export function buildArc(
  mode: 'three-point' | 'centre-point' | 'tangent',
  a: SketchPoint,
  b: SketchPoint,
  c?: SketchPoint,
): CadSketchEntity[] {
  if (mode === 'three-point' && c) {
    return [{ type: 'arc', x1: a[0], y1: a[1], xm: b[0], ym: b[1], x2: c[0], y2: c[1] }];
  }
  if (mode === 'centre-point' && c) {
    // a = centre, b = start, c = end; mid at half-angle on radius
    const r = dist(a, b);
    const midAngle =
      (Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.atan2(c[1] - a[1], c[0] - a[0])) / 2;
    const mid: SketchPoint = [a[0] + r * Math.cos(midAngle), a[1] + r * Math.sin(midAngle)];
    return [{ type: 'arc', x1: b[0], y1: b[1], xm: mid[0], ym: mid[1], x2: c[0], y2: c[1] }];
  }
  // tangent: a = start, b = tangent direction point, c = end.
  // Mid point chosen so the arc is tangent to a→b at a: centre on
  // the perpendicular through a, equidistant to a and c.
  if (!c) return [];
  const dir = unit(sub(b, a));
  const n = perp(dir);
  const denom = 2 * dot(sub(c, a), n);
  if (Math.abs(denom) < 1e-12) return [line(a, c)];
  const t = dot(sub(c, a), sub(c, a)) / denom;
  const centre = add(a, scalePt(n, t));
  const midAngle =
    (Math.atan2(a[1] - centre[1], a[0] - centre[0]) +
      Math.atan2(c[1] - centre[1], c[0] - centre[0])) /
    2;
  const r = Math.abs(t);
  const mid: SketchPoint = [centre[0] + r * Math.cos(midAngle), centre[1] + r * Math.sin(midAngle)];
  return [{ type: 'arc', x1: a[0], y1: a[1], xm: mid[0], ym: mid[1], x2: c[0], y2: c[1] }];
}

/** Ellipse as quadrant arcs through axis points (stated approximation). */
export function buildEllipse(
  centre: SketchPoint,
  rx: number,
  ry: number,
  rotationDeg = 0,
  arcSweepDeg = 360,
): CadSketchEntity[] {
  const pt = (deg: number): SketchPoint => {
    const r = (deg * Math.PI) / 180;
    return rotatePt(
      [centre[0] + rx * Math.cos(r), centre[1] + ry * Math.sin(r)],
      centre,
      rotationDeg,
    );
  };
  const steps = Math.max(1, Math.round(arcSweepDeg / 90));
  const out: CadSketchEntity[] = [];
  for (let i = 0; i < steps; i++) {
    const start = (arcSweepDeg / steps) * i;
    const mid = start + arcSweepDeg / steps / 2;
    const end = start + arcSweepDeg / steps;
    const [s, m, e] = [pt(start), pt(mid), pt(end)];
    out.push({ type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: e[0], y2: e[1] });
  }
  return out;
}

export function buildPolygon(
  mode: 'circumscribed' | 'inscribed' | 'edge',
  sides: number,
  a: SketchPoint,
  b: SketchPoint,
): CadSketchEntity[] {
  const n = Math.max(3, Math.min(64, Math.round(sides)));
  if (mode === 'edge') {
    // a→b is one edge; centre at apothem distance left of the edge
    const edge = sub(b, a);
    const apothem = len(edge) / (2 * Math.tan(Math.PI / n));
    const centre = add(scalePt(add(a, b), 0.5), scalePt(unit(perp(edge)), apothem));
    const startAngle = Math.atan2(a[1] - centre[1], a[0] - centre[0]);
    const r = dist(centre, a);
    const pts = Array.from({ length: n }, (_, i) => {
      const ang = startAngle + (i * 2 * Math.PI) / n;
      return [centre[0] + r * Math.cos(ang), centre[1] + r * Math.sin(ang)] as SketchPoint;
    });
    return buildLineChain(pts, true);
  }
  const given = dist(a, b);
  const r = mode === 'inscribed' ? given : given / Math.cos(Math.PI / n);
  const startAngle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const pts = Array.from({ length: n }, (_, i) => {
    const ang = startAngle + (i * 2 * Math.PI) / n;
    return [a[0] + r * Math.cos(ang), a[1] + r * Math.sin(ang)] as SketchPoint;
  });
  return buildLineChain(pts, true);
}

export function buildSlot(
  mode: 'centre-to-centre' | 'overall' | 'centre-point' | 'three-point-arc',
  a: SketchPoint,
  b: SketchPoint,
  width: number,
  c?: SketchPoint,
): CadSketchEntity[] {
  const r = width / 2;
  if (mode === 'three-point-arc' && c) {
    // Arc slot: centreline arc a→b→c offset by ±r (sampled arcs)
    const circ = circleThrough(a, b, c);
    if (!circ) return [];
    const centre: SketchPoint = [circ.cx, circ.cy];
    const at = (p: SketchPoint, radius: number): SketchPoint =>
      add(centre, scalePt(unit(sub(p, centre)), radius));
    const arcOf = (radius: number): CadSketchEntity => {
      const [s, m, e] = [at(a, radius), at(b, radius), at(c, radius)];
      return { type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: e[0], y2: e[1] };
    };
    const cap = (p: SketchPoint): CadSketchEntity => {
      const outer = at(p, circ.r + r);
      const inner = at(p, circ.r - r);
      const mid = add(p, scalePt(unit(sub(p, b)), r));
      return {
        type: 'arc',
        x1: outer[0],
        y1: outer[1],
        xm: mid[0],
        ym: mid[1],
        x2: inner[0],
        y2: inner[1],
      };
    };
    return [arcOf(circ.r + r), cap(c), arcOf(circ.r - r), cap(a)];
  }
  let start = a;
  let end = b;
  if (mode === 'overall') {
    const dir = unit(sub(b, a));
    start = add(a, scalePt(dir, r));
    end = sub(b, scalePt(dir, r));
  } else if (mode === 'centre-point') {
    // a = slot centre, b = one end centre
    start = sub(scalePt(a, 2), b);
    end = b;
  }
  const dir = unit(sub(end, start));
  const n = scalePt(perp(dir), r);
  const s1 = add(start, n);
  const e1 = add(end, n);
  const e2 = sub(end, n);
  const s2 = sub(start, n);
  return [
    line(s1, e1),
    {
      type: 'arc',
      x1: e1[0],
      y1: e1[1],
      xm: add(end, scalePt(dir, r))[0],
      ym: add(end, scalePt(dir, r))[1],
      x2: e2[0],
      y2: e2[1],
    },
    line(e2, s2),
    {
      type: 'arc',
      x1: s2[0],
      y1: s2[1],
      xm: sub(start, scalePt(dir, r))[0],
      ym: sub(start, scalePt(dir, r))[1],
      x2: s1[0],
      y2: s1[1],
    },
  ];
}

/** Spline sampled to line segments (explicit resolution). */
export function buildSpline(
  mode: 'control' | 'fit',
  points: SketchPoint[],
  segmentsPerSpan = 8,
): CadSketchEntity[] {
  if (points.length < 2) return [];
  const sampled: SketchPoint[] = [];
  if (mode === 'control') {
    // Bézier over all control points (de Casteljau)
    const total = segmentsPerSpan * (points.length - 1);
    for (let i = 0; i <= total; i++) {
      let pts = points.map((p) => [...p] as SketchPoint);
      const t = i / total;
      while (pts.length > 1) {
        pts = pts.slice(1).map((p, j) => add(scalePt(pts[j] as SketchPoint, 1 - t), scalePt(p, t)));
      }
      sampled.push(pts[0] as SketchPoint);
    }
  } else {
    // Catmull-Rom through fit points, endpoints duplicated
    const ext = [points[0] as SketchPoint, ...points, points[points.length - 1] as SketchPoint];
    for (let s = 0; s < points.length - 1; s++) {
      const [p0, p1, p2, p3] = [ext[s], ext[s + 1], ext[s + 2], ext[s + 3]] as SketchPoint[];
      for (let i = 0; i < segmentsPerSpan; i++) {
        const t = i / segmentsPerSpan;
        const t2 = t * t;
        const t3 = t2 * t;
        sampled.push([
          0.5 *
            (2 * p1[0] +
              (-p0[0] + p2[0]) * t +
              (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
              (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 *
            (2 * p1[1] +
              (-p0[1] + p2[1]) * t +
              (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
              (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    sampled.push(points[points.length - 1] as SketchPoint);
  }
  return buildLineChain(sampled);
}

/** Conic curve a→c with shoulder point b and rho (0..1), sampled. */
export function buildConic(
  a: SketchPoint,
  shoulder: SketchPoint,
  c: SketchPoint,
  rho = 0.5,
  segments = 16,
): CadSketchEntity[] {
  const w = Math.min(0.99, Math.max(0.01, rho)) / (1 - Math.min(0.99, Math.max(0.01, rho)));
  const pts: SketchPoint[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const b0 = (1 - t) * (1 - t);
    const b1 = 2 * w * t * (1 - t);
    const b2 = t * t;
    const denom = b0 + b1 + b2;
    pts.push([
      (b0 * a[0] + b1 * shoulder[0] + b2 * c[0]) / denom,
      (b0 * a[1] + b1 * shoulder[1] + b2 * c[1]) / denom,
    ]);
  }
  return buildLineChain(pts);
}

// --- Transforms -----------------------------------------------------

export const mapEntity = (
  e: CadSketchEntity,
  f: (p: SketchPoint) => SketchPoint,
): CadSketchEntity => {
  if (e.type === 'circle') {
    const c = f([e.cx, e.cy]);
    return { type: 'circle', cx: c[0], cy: c[1], r: e.r };
  }
  const [s, end] = [f([e.x1, e.y1]), f([e.x2, e.y2])];
  if (e.type === 'arc') {
    const m = f([e.xm, e.ym]);
    return { type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: end[0], y2: end[1] };
  }
  return line(s, end);
};

export const moveCopyEntities = (
  entities: CadSketchEntity[],
  delta: SketchPoint,
  copies = 1,
): CadSketchEntity[] =>
  Array.from({ length: Math.max(1, copies) }, (_, i) =>
    entities.map((e) => mapEntity(e, (p) => add(p, scalePt(delta, i + 1)))),
  ).flat();

export const rotateEntities = (
  entities: CadSketchEntity[],
  centre: SketchPoint,
  angleDeg: number,
): CadSketchEntity[] => entities.map((e) => mapEntity(e, (p) => rotatePt(p, centre, angleDeg)));

export function mirrorEntities(
  entities: CadSketchEntity[],
  axisA: SketchPoint,
  axisB: SketchPoint,
): CadSketchEntity[] {
  const dir = unit(sub(axisB, axisA));
  const reflect = (p: SketchPoint): SketchPoint => {
    const proj = add(axisA, scalePt(dir, dot(sub(p, axisA), dir)));
    return sub(scalePt(proj, 2), p);
  };
  return entities.map((e) => mapEntity(e, reflect));
}

export function circularPattern(
  entities: CadSketchEntity[],
  centre: SketchPoint,
  count: number,
  totalAngleDeg = 360,
): CadSketchEntity[] {
  const n = Math.max(1, Math.min(360, Math.round(count)));
  const step = totalAngleDeg >= 360 ? 360 / n : totalAngleDeg / Math.max(1, n - 1);
  return Array.from({ length: n }, (_, i) => rotateEntities(entities, centre, step * i)).flat();
}

export function rectangularPattern(
  entities: CadSketchEntity[],
  columns: number,
  rows: number,
  spacing: SketchPoint,
): CadSketchEntity[] {
  const out: CadSketchEntity[] = [];
  for (let r = 0; r < Math.max(1, rows); r++) {
    for (let c = 0; c < Math.max(1, columns); c++) {
      out.push(
        ...entities.map((e) => mapEntity(e, (p) => add(p, [c * spacing[0], r * spacing[1]]))),
      );
    }
  }
  return out;
}

export function offsetEntities(
  entities: CadSketchEntity[],
  distance: number,
  flip = false,
): CadSketchEntity[] {
  const d = flip ? -distance : distance;
  return entities.flatMap((e): CadSketchEntity[] => {
    if (e.type === 'circle') return e.r + d > 0 ? [{ ...e, r: e.r + d }] : [];
    if (e.type === 'line') {
      const n = scalePt(unit(perp(sub([e.x2, e.y2], [e.x1, e.y1]))), d);
      return [line(add([e.x1, e.y1], n), add([e.x2, e.y2], n))];
    }
    const circ = circleThrough([e.x1, e.y1], [e.xm, e.ym], [e.x2, e.y2]);
    if (!circ || circ.r + d <= 0) return [];
    const centre: SketchPoint = [circ.cx, circ.cy];
    const at = (p: SketchPoint) => add(centre, scalePt(unit(sub(p, centre)), circ.r + d));
    const [s, m, end] = [at([e.x1, e.y1]), at([e.xm, e.ym]), at([e.x2, e.y2])];
    return [{ type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: end[0], y2: end[1] }];
  });
}

/** Scale about a centre; factor or reference-dimension ratio. */
export function scaleEntities(
  entities: CadSketchEntity[],
  centre: SketchPoint,
  factor: number,
): CadSketchEntity[] {
  return entities.map((e) => {
    const scaled = mapEntity(e, (p) => add(centre, scalePt(sub(p, centre), factor)));
    return scaled.type === 'circle'
      ? { ...scaled, r: Math.abs(e.type === 'circle' ? e.r * factor : scaled.r) }
      : scaled;
  });
}

/** Trim a line to [from,to] parameters (0..1, extend allows outside). */
export function trimExtendLine(e: CadSketchEntity, from: number, to: number): CadSketchEntity[] {
  if (e.type !== 'line') return [e];
  const a: SketchPoint = [e.x1, e.y1];
  const dir = sub([e.x2, e.y2], a);
  return [line(add(a, scalePt(dir, from)), add(a, scalePt(dir, to)))];
}

/** Break a line/arc at a parameter into two entities. */
export function breakEntity(e: CadSketchEntity, at: number): CadSketchEntity[] {
  const t = Math.min(0.999, Math.max(0.001, at));
  if (e.type === 'line') return [...trimExtendLine(e, 0, t), ...trimExtendLine(e, t, 1)];
  if (e.type === 'arc') {
    const circ = circleThrough([e.x1, e.y1], [e.xm, e.ym], [e.x2, e.y2]);
    if (!circ) return [e];
    const centre: SketchPoint = [circ.cx, circ.cy];
    const ang = (p: SketchPoint) => Math.atan2(p[1] - centre[1], p[0] - centre[0]);
    const [a0, am, a1] = [ang([e.x1, e.y1]), ang([e.xm, e.ym]), ang([e.x2, e.y2])];
    const sweep = arcSweep(a0, am, a1);
    const atAngle = (f: number): SketchPoint => [
      centre[0] + circ.r * Math.cos(a0 + sweep * f),
      centre[1] + circ.r * Math.sin(a0 + sweep * f),
    ];
    const arcOf = (f0: number, f1: number): CadSketchEntity => {
      const [s, m, end] = [atAngle(f0), atAngle((f0 + f1) / 2), atAngle(f1)];
      return { type: 'arc', x1: s[0], y1: s[1], xm: m[0], ym: m[1], x2: end[0], y2: end[1] };
    };
    return [arcOf(0, t), arcOf(t, 1)];
  }
  return [e];
}

/** Fillet the corner where two lines meet; returns trimmed lines + arc. */
export function filletCorner(
  a: CadSketchEntity,
  b: CadSketchEntity,
  radius: number,
): CadSketchEntity[] {
  if (a.type !== 'line' || b.type !== 'line' || radius <= 0) return [a, b];
  const corner: SketchPoint = [a.x2, a.y2];
  const dirA = unit(sub([a.x1, a.y1], corner));
  const dirB = unit(sub([b.x2, b.y2], corner));
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(dirA, dirB))));
  if (angle < 1e-6 || Math.abs(angle - Math.PI) < 1e-6) return [a, b];
  const tangentDist = radius / Math.tan(angle / 2);
  const tA = add(corner, scalePt(dirA, tangentDist));
  const tB = add(corner, scalePt(dirB, tangentDist));
  const bisector = unit(add(dirA, dirB));
  const centre = add(corner, scalePt(bisector, radius / Math.sin(angle / 2)));
  const mid = add(centre, scalePt(unit(sub(corner, centre)), radius));
  return [
    line([a.x1, a.y1], tA),
    { type: 'arc', x1: tA[0], y1: tA[1], xm: mid[0], ym: mid[1], x2: tB[0], y2: tB[1] },
    line(tB, [b.x2, b.y2]),
  ];
}

/** Chamfer the corner where two lines meet (distance / distance). */
export function chamferCorner(
  a: CadSketchEntity,
  b: CadSketchEntity,
  distA: number,
  distB: number,
): CadSketchEntity[] {
  if (a.type !== 'line' || b.type !== 'line') return [a, b];
  const corner: SketchPoint = [a.x2, a.y2];
  const tA = add(corner, scalePt(unit(sub([a.x1, a.y1], corner)), distA));
  const tB = add(corner, scalePt(unit(sub([b.x2, b.y2], corner)), distB));
  return [line([a.x1, a.y1], tA), line(tA, tB), line(tB, [b.x2, b.y2])];
}

// --- Health ---------------------------------------------------------

export interface SketchProfile {
  entityIndexes: number[];
  closed: boolean;
  /** Signed area (shoelace over endpoints + arc mids); 0 when open. */
  area: number;
  /** Nesting depth: 0 outer, 1 island/hole, … */
  depth: number;
}
export interface SketchHealth {
  profiles: SketchProfile[];
  openEnds: SketchPoint[];
  tinyEntities: number[];
  duplicatePairs: Array<[number, number]>;
  selfIntersections: Array<{ a: number; b: number; point: SketchPoint }>;
  totalLength: number;
}

export const keyOf = (p: SketchPoint) => `${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`;

export function segmentIntersection(
  a: SketchPoint,
  b: SketchPoint,
  c: SketchPoint,
  d: SketchPoint,
): SketchPoint | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const denom = cross(r, s);
  if (Math.abs(denom) < 1e-12) return null;
  const t = cross(sub(c, a), s) / denom;
  const u = cross(sub(c, a), r) / denom;
  if (t <= 1e-9 || t >= 1 - 1e-9 || u <= 1e-9 || u >= 1 - 1e-9) return null;
  return add(a, scalePt(r, t));
}

export const pointInPolygon = (p: SketchPoint, poly: SketchPoint[]): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i] as SketchPoint;
    const [xj, yj] = poly[j] as SketchPoint;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
};
