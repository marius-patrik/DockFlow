import { lazyMousePoints } from './lazy-mouse-points';
import type { Vec3 } from './scene-types';
import { clampSculptValue, resampleStroke, type SculptBrush, type SculptDab } from './sculpt';
import { distance } from './sculpt-stroke-distance';
import { lerpVec } from './sculpt-stroke-lerp-vec';
import { sub } from './sculpt-stroke-sub';

function catmullRomPoints(points: SculptDab[]): SculptDab[] {
  if (points.length < 3) return points;
  const out: SculptDab[] = [];
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))] as SculptDab;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = at(i - 1).co;
    const p1 = at(i).co;
    const p2 = at(i + 1).co;
    const p3 = at(i + 2).co;
    for (let step = 0; step < 8; step++) {
      const t = step / 8;
      const t2 = t * t;
      const t3 = t2 * t;
      const co = [0, 1, 2].map(
        (axis) =>
          0.5 *
          (2 * (p1[axis] as number) +
            (-(p0[axis] as number) + (p2[axis] as number)) * t +
            (2 * (p0[axis] as number) -
              5 * (p1[axis] as number) +
              4 * (p2[axis] as number) -
              (p3[axis] as number)) *
              t2 +
            (-(p0[axis] as number) +
              3 * (p1[axis] as number) -
              3 * (p2[axis] as number) +
              (p3[axis] as number)) *
              t3),
      ) as Vec3;
      out.push({
        co,
        normal: at(i).normal,
        pressure: at(i).pressure + (at(i + 1).pressure - at(i).pressure) * t,
        delta: at(i + 1).delta,
      });
    }
  }
  out.push(points[points.length - 1] as SculptDab);
  return out;
}

function airbrushDabs(brush: SculptBrush, points: SculptDab[]): SculptDab[] {
  // Dabs accumulate over time even when the cursor is still: one
  // dab per interval (spacing fraction of a second, min 10ms),
  // interpolated between the timed samples. Samples without a
  // timestamp are treated as one interval apart.
  const interval = Math.max(10, brush.spacing * 1000);
  const timed = points.map((point, i) => ({
    ...point,
    time: point.time ?? i * interval,
  }));
  const start = timed[0]?.time ?? 0;
  const end = timed[timed.length - 1]?.time ?? start;
  const dabs: SculptDab[] = [];
  for (let time = start; time <= end && dabs.length < 4000; time += interval) {
    let segment = timed.length - 1;
    for (let i = 1; i < timed.length; i++) {
      if (
        (timed[i] as SculptDab).time !== undefined &&
        ((timed[i] as SculptDab).time as number) >= time
      ) {
        segment = i;
        break;
      }
    }
    const b = timed[segment] as SculptDab & { time: number };
    const a = timed[Math.max(0, segment - 1)] as SculptDab & { time: number };
    const span = Math.max(1e-6, b.time - a.time);
    const t = clampSculptValue((time - a.time) / span, 0, 1);
    dabs.push({
      co: lerpVec(a.co, b.co, t),
      normal: b.normal,
      pressure: a.pressure + (b.pressure - a.pressure) * t,
      delta: b.delta,
      time,
    });
  }
  if (dabs.length === 0 && timed.length > 0) dabs.push(timed[0] as SculptDab);
  return dabs;
}

function jitterDabs(brush: SculptBrush, dabs: SculptDab[]): SculptDab[] {
  const jitter = brush.jitter ?? 0;
  if (jitter <= 0) return dabs;
  let state = (brush.seed ?? 1) >>> 0 || 1;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return dabs.map((dab) => {
    // Offset inside the tangent plane of the dab normal.
    const helper: Vec3 = Math.abs(dab.normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const tangentRaw: Vec3 = [
      dab.normal[1] * helper[2] - dab.normal[2] * helper[1],
      dab.normal[2] * helper[0] - dab.normal[0] * helper[2],
      dab.normal[0] * helper[1] - dab.normal[1] * helper[0],
    ];
    const tangentLength = Math.hypot(...tangentRaw) || 1;
    const tangent = tangentRaw.map((v) => v / tangentLength) as Vec3;
    const bitangent: Vec3 = [
      dab.normal[1] * tangent[2] - dab.normal[2] * tangent[1],
      dab.normal[2] * tangent[0] - dab.normal[0] * tangent[2],
      dab.normal[0] * tangent[1] - dab.normal[1] * tangent[0],
    ];
    const angle = random() * Math.PI * 2;
    const magnitude = jitter * brush.radius * random();
    return {
      ...dab,
      co: [
        dab.co[0] + (tangent[0] * Math.cos(angle) + bitangent[0] * Math.sin(angle)) * magnitude,
        dab.co[1] + (tangent[1] * Math.cos(angle) + bitangent[1] * Math.sin(angle)) * magnitude,
        dab.co[2] + (tangent[2] * Math.cos(angle) + bitangent[2] * Math.sin(angle)) * magnitude,
      ] as Vec3,
    };
  });
}

/** Generate the dab list for a stroke under the brush's stroke
 * method, lazy-mouse radius and jitter (slice 18). */
export function strokeDabs(brush: SculptBrush, points: SculptDab[]): SculptDab[] {
  if (points.length === 0) return [];
  const method = brush.strokeMethod ?? 'space';
  const smoothed = lazyMousePoints(points, brush.lazyRadius ?? 0);
  const step = brush.spacing * brush.radius;
  let dabs: SculptDab[];
  switch (method) {
    case 'airbrush':
      dabs = airbrushDabs(brush, smoothed);
      break;
    case 'anchored': {
      // One dab anchored at the stroke start; drag distance scales
      // the brush radius (Blender anchored stroke).
      const first = smoothed[0] as SculptDab;
      const last = smoothed[smoothed.length - 1] as SculptDab;
      const drag = distance(first.co, last.co);
      dabs = [
        {
          ...first,
          delta: sub(last.co, first.co),
          radiusScale: clampSculptValue(drag / Math.max(brush.radius, 1e-6), 0.1, 4),
        },
      ];
      break;
    }
    case 'line': {
      const first = smoothed[0] as SculptDab;
      const last = smoothed[smoothed.length - 1] as SculptDab;
      dabs = resampleStroke([{ ...first }, { ...last, delta: sub(last.co, first.co) }], step);
      break;
    }
    case 'curve':
      dabs = resampleStroke(catmullRomPoints(smoothed), step);
      break;
    default:
      dabs = resampleStroke(smoothed, step);
  }
  return jitterDabs(brush, dabs).slice(0, 8000);
}
