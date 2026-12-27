import type { BlenderMesh, Vec3 } from './scene-types';
import {
  clampSculptValue,
  cloneSculptMesh,
  resampleStroke,
  type SculptBrush,
  type SculptDab,
  sculptDataOf,
} from './sculpt';

/** Sculpt stroke methods + region geometry (slice 18, parity §6):
 * space / airbrush / anchored / line / curve dab generation with
 * jitter and lazy-mouse stabilisation, short-edge collapse for the
 * Simplify brush, and lasso region tests for box/lasso masking and
 * hiding. Everything is deterministic: jitter uses a seeded RNG so
 * a stroke replays exactly through MCP. */

export type SculptStrokeMethod = 'space' | 'airbrush' | 'anchored' | 'line' | 'curve';

export const SCULPT_STROKE_METHODS: SculptStrokeMethod[] = [
  'space',
  'airbrush',
  'anchored',
  'line',
  'curve',
];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const distance = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b));

/** Lazy mouse: the brush anchor lags behind the cursor by
 * lazyRadius, smoothing hand jitter out of the stroke path. */
export function lazyMousePoints(points: SculptDab[], lazyRadius: number): SculptDab[] {
  if (lazyRadius <= 0 || points.length === 0) return points;
  const out: SculptDab[] = [points[0] as SculptDab];
  let anchor = (points[0] as SculptDab).co;
  for (let i = 1; i < points.length; i++) {
    const point = points[i] as SculptDab;
    const gap = distance(point.co, anchor);
    if (gap > lazyRadius) {
      anchor = lerpVec(point.co, anchor, lazyRadius / gap);
    }
    out.push({ ...point, co: [...anchor] as Vec3 });
  }
  return out;
}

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

/** Collapse edges shorter than maxLength whose midpoint lies within
 * radius of centre (Simplify brush / dyntopo collapse). Shortest
 * first, one collapse per pass so indices stay valid; sculpt mask/
 * colour and paint weights average onto the merged vertex, face
 * sets/hidden carry over, degenerate faces drop, multires stack
 * drops (topology change, as with remesh/trim). */
export function collapseShortEdges(
  mesh: BlenderMesh,
  centre: Vec3,
  radius: number,
  maxLength: number,
): BlenderMesh {
  let result = cloneSculptMesh(mesh);
  if (result.sculpt) delete result.sculpt.multires;
  const limit = clampSculptValue(maxLength, 0.0001, 10);
  for (let pass = 0; pass < 512; pass++) {
    const edges = new Map<string, [number, number]>();
    for (const face of result.faces) {
      for (let i = 0; i < face.length; i++) {
        const a = face[i] as number;
        const b = face[(i + 1) % face.length] as number;
        if (a !== b) edges.set(a < b ? `${a}-${b}` : `${b}-${a}`, a < b ? [a, b] : [b, a]);
      }
    }
    let shortest: [number, number] | null = null;
    let shortestLength = limit;
    for (const [a, b] of edges.values()) {
      const va = result.vertices[a] as Vec3;
      const vb = result.vertices[b] as Vec3;
      const length = distance(va, vb);
      if (length >= shortestLength) continue;
      const midpoint = lerpVec(va, vb, 0.5);
      if (radius > 0 && distance(midpoint, centre) > radius) continue;
      shortest = [a, b];
      shortestLength = length;
    }
    if (!shortest) break;
    const [keep, drop] = shortest;
    const data = sculptDataOf(result);
    const keepVertex = result.vertices[keep] as Vec3;
    const dropVertex = result.vertices[drop] as Vec3;
    const merged = lerpVec(keepVertex, dropVertex, 0.5);
    const remap = new Map<number, number>();
    const vertices: Vec3[] = [];
    const mask: number[] = [];
    const colors: Vec3[] = [];
    const groupWeights = (result.paint?.vertexGroups ?? []).map(() => [] as number[]);
    const indexOf = (v: number): number => {
      const source = v === drop ? keep : v;
      let next = remap.get(source);
      if (next === undefined) {
        next = vertices.length;
        remap.set(source, next);
        if (source === keep) {
          vertices.push(merged);
          mask.push(((data.mask[keep] as number) + (data.mask[drop] as number)) / 2);
          const ca = data.colors[keep] as Vec3;
          const cb = data.colors[drop] as Vec3;
          colors.push(lerpVec(ca, cb, 0.5));
          groupWeights.forEach((weights, g) => {
            const group = result.paint?.vertexGroups[g];
            weights.push(((group?.weights[keep] ?? 0) + (group?.weights[drop] ?? 0)) / 2);
          });
        } else {
          vertices.push([...(result.vertices[source] as Vec3)] as Vec3);
          mask.push(data.mask[source] as number);
          colors.push([...(data.colors[source] as Vec3)] as Vec3);
          groupWeights.forEach((weights, g) => {
            weights.push(result.paint?.vertexGroups[g]?.weights[source] ?? 0);
          });
        }
      }
      return next;
    };
    const faces: number[][] = [];
    const faceSets: number[] = [];
    const hiddenFaces: boolean[] = [];
    result.faces.forEach((face, faceIndex) => {
      const mapped = [...new Set(face.map(indexOf))];
      if (mapped.length < 3) return;
      faces.push(mapped);
      faceSets.push(data.faceSets[faceIndex] as number);
      hiddenFaces.push(data.hiddenFaces?.[faceIndex] ?? false);
    });
    result = {
      vertices,
      faces,
      shadeSmooth: result.shadeSmooth,
      sculpt: { mask, faceSets, colors, hiddenFaces },
      ...(result.paint
        ? {
            paint: {
              vertexGroups: result.paint.vertexGroups.map((group, g) => ({
                name: group.name,
                weights: groupWeights[g] as number[],
                ...(group.locked ? { locked: true } : {}),
              })),
              ...(result.paint.activeGroup ? { activeGroup: result.paint.activeGroup } : {}),
              palettes: result.paint.palettes,
            },
          }
        : {}),
    };
  }
  return result;
}

/** Lasso region test: project the point and polygon onto the plane
 * perpendicular to normal, then even-odd point-in-polygon. */
export function pointInLasso(point: Vec3, polygon: Vec3[], normal: Vec3): boolean {
  if (polygon.length < 3) return false;
  const length = Math.hypot(...normal) || 1;
  const n = normal.map((v) => v / length) as Vec3;
  const helper: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const uRaw: Vec3 = [
    n[1] * helper[2] - n[2] * helper[1],
    n[2] * helper[0] - n[0] * helper[2],
    n[0] * helper[1] - n[1] * helper[0],
  ];
  const uLength = Math.hypot(...uRaw) || 1;
  const u = uRaw.map((v) => v / uLength) as Vec3;
  const v: Vec3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const project = (p: Vec3): [number, number] => [
    p[0] * u[0] + p[1] * u[1] + p[2] * u[2],
    p[0] * v[0] + p[1] * v[1] + p[2] * v[2],
  ];
  const [x, y] = project(point);
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = project(polygon[i] as Vec3);
    const [xj, yj] = project(polygon[j] as Vec3);
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
