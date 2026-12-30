import { dashRuns } from '../../../functions/illustrator/dash-runs';
import type { StrokeStyle, Vec } from '../../../functions/illustrator/model';
import { dashPolyline } from './dash-polyline';
import { vecAt } from './part-01-vec-at';
import { signedArea } from './signed-area';
import { unit } from './unit';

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
