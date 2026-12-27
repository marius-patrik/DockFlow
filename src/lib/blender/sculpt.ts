import { faceCentroid, faceNormal, meshEdges } from './mesh-geometry';

export { dynamicTopology, voxelRemesh } from './sculpt-remesh';

import type { BlenderMesh, Vec3 } from './scene-types';
import { cloneMultires, multiresOf, syncMultiresAfterEdit } from './sculpt-multires';

/** Sculpt mode engine (slice 14, parity §6): deterministic brush
 * strokes over the editable mesh, executed server-side. A stroke is
 * a polyline of surface samples (position + normal + pressure +
 * optional drag delta); the engine resamples it into dabs by spacing,
 * mirrors dabs across the symmetry axes, and displaces vertices by
 * brush type × falloff curve × (1 − mask). Mask and face-set data
 * live on the mesh (scene-types sculpt field) and stay aligned
 * through every operator here. Same input always produces the same
 * output (seeded where randomness is involved), so strokes replay
 * exactly for verification and agents. */

export type SculptBrushType =
  | 'draw'
  | 'drawSharp'
  | 'clay'
  | 'clayStrips'
  | 'layer'
  | 'inflate'
  | 'blob'
  | 'crease'
  | 'smooth'
  | 'flatten'
  | 'fill'
  | 'scrape'
  | 'pinch'
  | 'grab'
  | 'snakeHook'
  | 'thumb'
  | 'nudge'
  | 'rotate'
  | 'slideRelax'
  | 'mask'
  | 'faceSet'
  | 'paint';

export type SculptFalloff = 'smooth' | 'sharp' | 'root' | 'linear' | 'constant' | 'custom';

export interface SculptBrush {
  type: SculptBrushType;
  /** Brush radius in object-local units. */
  radius: number;
  /** 0..2; displacement scale is strength × radius × 0.25 per dab. */
  strength: number;
  falloff: SculptFalloff;
  /** Custom falloff curve control values at t = 0..1 (falloff
   * 'custom'); linearly interpolated, clamped 0..1. */
  falloffCurve?: number[];
  invert: boolean;
  /** Dab spacing as a fraction of radius (Blender space stroke). */
  spacing: number;
  /** Plane offset along the dab normal for clay/flatten/fill/scrape. */
  planeOffset: number;
  /** 0..1 extra Laplacian smoothing after displacement. */
  autosmooth: number;
  /** Mirror dabs across these local axes. */
  symmetry: [boolean, boolean, boolean];
  /** Face-set id painted by the faceSet brush. */
  faceSetId: number;
  /** Paint colour for the paint brush (linear RGB 0..1). */
  color: Vec3;
}

export interface SculptDab {
  co: Vec3;
  normal: Vec3;
  pressure: number;
  /** Drag delta since the previous sample (grab-family brushes). */
  delta?: Vec3;
}

export const SCULPT_BRUSHES: SculptBrushType[] = [
  'draw',
  'drawSharp',
  'clay',
  'clayStrips',
  'layer',
  'inflate',
  'blob',
  'crease',
  'smooth',
  'flatten',
  'fill',
  'scrape',
  'pinch',
  'grab',
  'snakeHook',
  'thumb',
  'nudge',
  'rotate',
  'slideRelax',
  'mask',
  'faceSet',
  'paint',
];

export function defaultSculptBrush(): SculptBrush {
  return {
    type: 'draw',
    radius: 0.5,
    strength: 0.5,
    falloff: 'smooth',
    invert: false,
    spacing: 0.1,
    planeOffset: 0,
    autosmooth: 0,
    symmetry: [false, false, false],
    faceSetId: 1,
    color: [0.8, 0.2, 0.2],
  };
}

export const clampSculptValue = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const clamp = clampSculptValue;

export function normalizeSculptBrush(brush: SculptBrush): SculptBrush {
  const base = defaultSculptBrush();
  return {
    type: SCULPT_BRUSHES.includes(brush.type) ? brush.type : base.type,
    radius: clamp(brush.radius, 0.001, 100),
    strength: clamp(brush.strength, 0, 2),
    falloff: ['smooth', 'sharp', 'root', 'linear', 'constant', 'custom'].includes(brush.falloff)
      ? brush.falloff
      : base.falloff,
    falloffCurve: brush.falloffCurve?.slice(0, 32).map((v) => clamp(v, 0, 1)),
    invert: brush.invert === true,
    spacing: clamp(brush.spacing, 0.01, 2),
    planeOffset: clamp(brush.planeOffset, -10, 10),
    autosmooth: clamp(brush.autosmooth, 0, 1),
    symmetry: [
      brush.symmetry?.[0] === true,
      brush.symmetry?.[1] === true,
      brush.symmetry?.[2] === true,
    ],
    faceSetId: Math.max(0, Math.min(100000, Math.round(brush.faceSetId || 0))),
    color: [
      clamp(brush.color?.[0] ?? 0, 0, 1),
      clamp(brush.color?.[1] ?? 0, 0, 1),
      clamp(brush.color?.[2] ?? 0, 0, 1),
    ],
  };
}

/** Falloff weight at normalised distance t (0 centre, 1 rim). */
export function sculptFalloffWeight(brush: SculptBrush, t: number): number {
  const x = clamp(t, 0, 1);
  switch (brush.falloff) {
    case 'constant':
      return x < 1 ? 1 : 0;
    case 'linear':
      return 1 - x;
    case 'root':
      return Math.sqrt(Math.max(0, 1 - x * x));
    case 'sharp':
      return (1 - x) ** 3;
    case 'custom': {
      const curve = brush.falloffCurve;
      if (!curve || curve.length === 0) return 1 - x;
      if (curve.length === 1) return curve[0] as number;
      const pos = x * (curve.length - 1);
      const i = Math.min(curve.length - 2, Math.floor(pos));
      const f = pos - i;
      return (curve[i] as number) * (1 - f) + (curve[i + 1] as number) * f;
    }
    default: {
      // Smooth (Blender default): cosine-shaped, flat at centre/rim.
      const s = 1 - x * x;
      return s * s * (3 - 2 * s);
    }
  }
}

type SculptData = NonNullable<BlenderMesh['sculpt']>;

/** Sculpt arrays aligned to the mesh, repairing any length drift. */
export function sculptDataOf(mesh: BlenderMesh): SculptData {
  const data = mesh.sculpt;
  const mask = mesh.vertices.map((_, i) => clamp(data?.mask[i] ?? 0, 0, 1));
  const faceSets = mesh.faces.map((_, i) => Math.max(0, Math.round(data?.faceSets[i] ?? 0)));
  const colors = mesh.vertices.map((_, i) => {
    const c = data?.colors[i];
    return c
      ? ([clamp(c[0], 0, 1), clamp(c[1], 0, 1), clamp(c[2], 0, 1)] as Vec3)
      : ([1, 1, 1] as Vec3);
  });
  const multires = multiresOf(mesh);
  return { mask, faceSets, colors, ...(multires ? { multires: cloneMultires(multires) } : {}) };
}

export function cloneSculptMesh(mesh: BlenderMesh): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    shadeSmooth: mesh.shadeSmooth,
    sculpt: sculptDataOf(mesh),
  };
}

export function vertexNormals(mesh: BlenderMesh): Vec3[] {
  const normals = mesh.vertices.map((): Vec3 => [0, 0, 0]);
  for (const face of mesh.faces) {
    const n = faceNormal(mesh, face);
    // Area weighting via Newell magnitude is lost in faceNormal's
    // normalisation; unit face normals are the sculpt convention here.
    for (const index of face) {
      const acc = normals[index] as Vec3;
      acc[0] += n[0];
      acc[1] += n[1];
      acc[2] += n[2];
    }
  }
  return normals.map((n) => {
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / len, n[1] / len, n[2] / len] as Vec3;
  });
}

function neighborLists(mesh: BlenderMesh): number[][] {
  const lists = mesh.vertices.map(() => new Set<number>());
  for (const [a, b] of meshEdges(mesh)) {
    lists[a]?.add(b);
    lists[b]?.add(a);
  }
  return lists.map((set) => [...set]);
}

/** Resample a stroke polyline into evenly spaced dabs. */
export function resampleStroke(points: SculptDab[], spacing: number): SculptDab[] {
  if (points.length === 0) return [];
  const step = Math.max(1e-6, spacing);
  const dabs: SculptDab[] = [points[0] as SculptDab];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as SculptDab;
    const b = points[i] as SculptDab;
    const length = Math.hypot(b.co[0] - a.co[0], b.co[1] - a.co[1], b.co[2] - a.co[2]);
    let travelled = step - carry;
    while (travelled <= length) {
      const t = length === 0 ? 0 : travelled / length;
      dabs.push({
        co: [
          a.co[0] + (b.co[0] - a.co[0]) * t,
          a.co[1] + (b.co[1] - a.co[1]) * t,
          a.co[2] + (b.co[2] - a.co[2]) * t,
        ],
        normal: b.normal,
        pressure: a.pressure + (b.pressure - a.pressure) * t,
        delta: b.delta,
      });
      travelled += step;
    }
    carry = length - (travelled - step);
  }
  const last = points[points.length - 1] as SculptDab;
  const tail = dabs[dabs.length - 1] as SculptDab;
  if (
    Math.hypot(last.co[0] - tail.co[0], last.co[1] - tail.co[1], last.co[2] - tail.co[2]) > 1e-9
  ) {
    dabs.push(last);
  }
  return dabs;
}

function mirroredDabs(dab: SculptDab, symmetry: [boolean, boolean, boolean]): SculptDab[] {
  let variants: SculptDab[] = [dab];
  for (let axis = 0; axis < 3; axis++) {
    if (!symmetry[axis]) continue;
    const flipped = variants.map((variant) => {
      const co = [...variant.co] as Vec3;
      const normal = [...variant.normal] as Vec3;
      const delta = variant.delta ? ([...variant.delta] as Vec3) : undefined;
      co[axis] = -(co[axis] as number);
      normal[axis] = -(normal[axis] as number);
      if (delta) delta[axis] = -(delta[axis] as number);
      return { ...variant, co, normal, delta };
    });
    variants = [...variants, ...flipped];
  }
  return variants;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Apply one brush stroke. Returns a new mesh; input is untouched. */
export function applySculptStroke(
  mesh: BlenderMesh,
  brushInput: SculptBrush,
  points: SculptDab[],
): BlenderMesh {
  const brush = normalizeSculptBrush(brushInput);
  const result = cloneSculptMesh(mesh);
  const data = result.sculpt as SculptData;
  if (points.length === 0 || result.vertices.length === 0) return result;
  const dabs = resampleStroke(
    points.map((p) => ({ ...p, pressure: clamp(p.pressure, 0, 1) })),
    brush.spacing * brush.radius,
  ).flatMap((dab) => mirroredDabs(dab, brush.symmetry));
  const neighbors = neighborLists(result);
  const sign = brush.invert ? -1 : 1;
  // Layer brush caps total height per stroke: remember start heights
  // along each dab normal is overkill; cap displacement magnitude.
  const layerCap = brush.radius * 0.25;
  const displaced = new Map<number, number>();

  for (const dab of dabs) {
    const normals = vertexNormals(result);
    const amount = brush.strength * brush.radius * 0.25 * dab.pressure;
    const planePoint: Vec3 = [
      dab.co[0] + dab.normal[0] * brush.planeOffset,
      dab.co[1] + dab.normal[1] * brush.planeOffset,
      dab.co[2] + dab.normal[2] * brush.planeOffset,
    ];
    if (brush.type === 'faceSet') {
      result.faces.forEach((face, faceIndex) => {
        const centroid = faceCentroid(result, face);
        if (Math.hypot(...sub(centroid, dab.co)) <= brush.radius) {
          data.faceSets[faceIndex] = brush.invert ? 0 : brush.faceSetId;
        }
      });
      continue;
    }
    for (let i = 0; i < result.vertices.length; i++) {
      const vertex = result.vertices[i] as Vec3;
      const distance = Math.hypot(...sub(vertex, dab.co));
      if (distance > brush.radius) continue;
      const weight = sculptFalloffWeight(brush, distance / brush.radius);
      if (weight <= 0) continue;
      const free = 1 - (data.mask[i] as number);
      if (brush.type === 'mask') {
        const delta = brush.strength * weight * dab.pressure * sign;
        data.mask[i] = clamp((data.mask[i] as number) + delta, 0, 1);
        continue;
      }
      if (brush.type === 'paint') {
        const mix = clamp(brush.strength * weight * dab.pressure, 0, 1) * free;
        const current = data.colors[i] as Vec3;
        data.colors[i] = [
          current[0] + (brush.color[0] - current[0]) * mix,
          current[1] + (brush.color[1] - current[1]) * mix,
          current[2] + (brush.color[2] - current[2]) * mix,
        ];
        continue;
      }
      if (free <= 0) continue;
      const w = weight * free;
      const normal = normals[i] as Vec3;
      const move = (delta: Vec3) => {
        vertex[0] += delta[0];
        vertex[1] += delta[1];
        vertex[2] += delta[2];
      };
      switch (brush.type) {
        case 'draw':
        case 'drawSharp':
        case 'inflate':
        case 'blob': {
          const sharpen = brush.type === 'drawSharp' ? weight : 1;
          const a = amount * w * sharpen * sign;
          move([normal[0] * a, normal[1] * a, normal[2] * a]);
          break;
        }
        case 'crease': {
          const a = -amount * w * sign;
          move([normal[0] * a, normal[1] * a, normal[2] * a]);
          // Pinch toward the dab centre tangentially, sharpening the fold.
          const toCentre = sub(dab.co, vertex);
          const along = dot(toCentre, normal);
          const tangent: Vec3 = [
            toCentre[0] - normal[0] * along,
            toCentre[1] - normal[1] * along,
            toCentre[2] - normal[2] * along,
          ];
          const pull = 0.3 * w * brush.strength;
          move([tangent[0] * pull, tangent[1] * pull, tangent[2] * pull]);
          break;
        }
        case 'layer': {
          const used = displaced.get(i) ?? 0;
          const step = Math.min(amount * w, Math.max(0, layerCap - used)) * sign;
          displaced.set(i, used + Math.abs(step));
          move([normal[0] * step, normal[1] * step, normal[2] * step]);
          break;
        }
        case 'clay':
        case 'clayStrips':
        case 'flatten':
        case 'fill':
        case 'scrape': {
          const height = dot(sub(vertex, planePoint), dab.normal);
          const applies =
            brush.type === 'flatten' ? true : brush.type === 'scrape' ? height > 0 : height < 0;
          if (!applies) break;
          const target =
            brush.type === 'clay' || brush.type === 'clayStrips'
              ? Math.min(-height, amount) // build up toward the plane
              : -height;
          const a = target * clamp(brush.strength, 0, 1) * w * (brush.invert ? -1 : 1);
          move([dab.normal[0] * a, dab.normal[1] * a, dab.normal[2] * a]);
          break;
        }
        case 'smooth':
        case 'slideRelax': {
          const around = neighbors[i] ?? [];
          if (around.length === 0) break;
          const average: Vec3 = [0, 0, 0];
          for (const n of around) {
            const v = result.vertices[n] as Vec3;
            average[0] += v[0] / around.length;
            average[1] += v[1] / around.length;
            average[2] += v[2] / around.length;
          }
          const blend = clamp(brush.strength, 0, 1) * w;
          if (brush.type === 'slideRelax') {
            // Tangential only: relax topology without shrinking volume.
            const delta = sub(average, vertex);
            const along = dot(delta, normal);
            move([
              (delta[0] - normal[0] * along) * blend,
              (delta[1] - normal[1] * along) * blend,
              (delta[2] - normal[2] * along) * blend,
            ]);
          } else {
            move([
              (average[0] - vertex[0]) * blend,
              (average[1] - vertex[1]) * blend,
              (average[2] - vertex[2]) * blend,
            ]);
          }
          break;
        }
        case 'pinch': {
          const toCentre = sub(dab.co, vertex);
          const pull = 0.5 * clamp(brush.strength, 0, 1) * w * sign;
          move([toCentre[0] * pull, toCentre[1] * pull, toCentre[2] * pull]);
          break;
        }
        case 'grab':
        case 'snakeHook':
        case 'thumb':
        case 'nudge': {
          const delta = dab.delta ?? [0, 0, 0];
          const scale = brush.type === 'snakeHook' ? 1 : brush.type === 'thumb' ? 0.5 : 1;
          move([delta[0] * w * scale, delta[1] * w * scale, delta[2] * w * scale]);
          if (brush.type === 'snakeHook') {
            // Stretch along the drag direction as it pulls.
            const a = amount * 0.5 * w;
            move([normal[0] * a, normal[1] * a, normal[2] * a]);
          }
          break;
        }
        case 'rotate': {
          const angle = brush.strength * w * sign * 0.5;
          const rel = sub(vertex, dab.co);
          const axis = dab.normal;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const cross: Vec3 = [
            axis[1] * rel[2] - axis[2] * rel[1],
            axis[2] * rel[0] - axis[0] * rel[2],
            axis[0] * rel[1] - axis[1] * rel[0],
          ];
          const along = dot(axis, rel);
          const rotated: Vec3 = [
            rel[0] * cos + cross[0] * sin + axis[0] * along * (1 - cos),
            rel[1] * cos + cross[1] * sin + axis[1] * along * (1 - cos),
            rel[2] * cos + cross[2] * sin + axis[2] * along * (1 - cos),
          ];
          vertex[0] = dab.co[0] + rotated[0];
          vertex[1] = dab.co[1] + rotated[1];
          vertex[2] = dab.co[2] + rotated[2];
          break;
        }
        default:
          break;
      }
    }
    if (brush.autosmooth > 0 && brush.type !== 'smooth' && brush.type !== 'mask') {
      const before = result.vertices.map((v) => [...v] as Vec3);
      for (let i = 0; i < result.vertices.length; i++) {
        const vertex = before[i] as Vec3;
        if (Math.hypot(...sub(vertex, dab.co)) > brush.radius) continue;
        const around = neighbors[i] ?? [];
        if (around.length === 0) continue;
        const average: Vec3 = [0, 0, 0];
        for (const n of around) {
          const v = before[n] as Vec3;
          average[0] += v[0] / around.length;
          average[1] += v[1] / around.length;
          average[2] += v[2] / around.length;
        }
        const blend = brush.autosmooth * (1 - (data.mask[i] as number)) * 0.5;
        const target = result.vertices[i] as Vec3;
        target[0] += (average[0] - vertex[0]) * blend;
        target[1] += (average[1] - vertex[1]) * blend;
        target[2] += (average[2] - vertex[2]) * blend;
      }
    }
  }
  return syncMultiresAfterEdit(result);
}

export type SculptFilterType =
  | 'smooth'
  | 'inflate'
  | 'scale'
  | 'random'
  | 'relax'
  | 'surfaceSmooth'
  | 'sharpen'
  | 'enhanceDetails'
  | 'eraseDisplacement';

export const SCULPT_FILTERS: SculptFilterType[] = [
  'smooth',
  'inflate',
  'scale',
  'random',
  'relax',
  'surfaceSmooth',
  'sharpen',
  'enhanceDetails',
  'eraseDisplacement',
];

/** Whole-mesh sculpt filter (Blender Sculpt menu filters). Mask
 * protects vertices; seed makes 'random' reproducible. */
export function applySculptFilter(
  mesh: BlenderMesh,
  filter: SculptFilterType,
  strength: number,
  iterations: number,
  seed = 1,
): BlenderMesh {
  let result = cloneSculptMesh(mesh);
  const amount = clamp(strength, -2, 2);
  const rounds = Math.max(1, Math.min(100, Math.round(iterations)));
  let state = seed >>> 0 || 1;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const centroid: Vec3 = [0, 0, 0];
  for (const v of result.vertices) {
    centroid[0] += v[0] / Math.max(1, result.vertices.length);
    centroid[1] += v[1] / Math.max(1, result.vertices.length);
    centroid[2] += v[2] / Math.max(1, result.vertices.length);
  }
  for (let round = 0; round < rounds; round++) {
    const data = result.sculpt as SculptData;
    const neighbors = neighborLists(result);
    const normals = vertexNormals(result);
    const before = result.vertices.map((v) => [...v] as Vec3);
    result.vertices.forEach((vertex, i) => {
      const free = 1 - (data.mask[i] as number);
      if (free <= 0) return;
      const around = neighbors[i] ?? [];
      const average: Vec3 = [0, 0, 0];
      for (const n of around) {
        const v = before[n] as Vec3;
        average[0] += v[0] / Math.max(1, around.length);
        average[1] += v[1] / Math.max(1, around.length);
        average[2] += v[2] / Math.max(1, around.length);
      }
      const laplacian = sub(average, before[i] as Vec3);
      const normal = normals[i] as Vec3;
      const move = (delta: Vec3) => {
        vertex[0] += delta[0] * free;
        vertex[1] += delta[1] * free;
        vertex[2] += delta[2] * free;
      };
      switch (filter) {
        case 'smooth':
        case 'surfaceSmooth':
          move([
            laplacian[0] * amount * 0.5,
            laplacian[1] * amount * 0.5,
            laplacian[2] * amount * 0.5,
          ]);
          break;
        case 'relax': {
          const along = dot(laplacian, normal);
          move([
            (laplacian[0] - normal[0] * along) * amount * 0.5,
            (laplacian[1] - normal[1] * along) * amount * 0.5,
            (laplacian[2] - normal[2] * along) * amount * 0.5,
          ]);
          break;
        }
        case 'sharpen':
        case 'enhanceDetails':
          move([
            -laplacian[0] * amount * 0.5,
            -laplacian[1] * amount * 0.5,
            -laplacian[2] * amount * 0.5,
          ]);
          break;
        case 'inflate':
          move([normal[0] * amount * 0.05, normal[1] * amount * 0.05, normal[2] * amount * 0.05]);
          break;
        case 'scale': {
          const rel = sub(before[i] as Vec3, centroid);
          move([rel[0] * amount * 0.05, rel[1] * amount * 0.05, rel[2] * amount * 0.05]);
          break;
        }
        case 'random': {
          const a = amount * 0.05;
          move([(random() - 0.5) * a, (random() - 0.5) * a, (random() - 0.5) * a]);
          break;
        }
        case 'eraseDisplacement':
          move([
            laplacian[0] * clamp(amount, 0, 1),
            laplacian[1] * clamp(amount, 0, 1),
            laplacian[2] * clamp(amount, 0, 1),
          ]);
          break;
      }
    });
    result = { ...result, sculpt: data };
  }
  return syncMultiresAfterEdit(result);
}

export type SculptMaskOperator =
  'invert' | 'clear' | 'blur' | 'sharpen' | 'expand' | 'contract' | 'fill';

export function applySculptMaskOperator(
  mesh: BlenderMesh,
  operator: SculptMaskOperator,
  iterations = 1,
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = result.sculpt as SculptData;
  const neighbors = neighborLists(result);
  const rounds = Math.max(1, Math.min(50, Math.round(iterations)));
  for (let round = 0; round < rounds; round++) {
    const before = [...data.mask];
    data.mask = before.map((value, i) => {
      const around = neighbors[i] ?? [];
      const neighbourValues = around.map((n) => before[n] as number);
      const average =
        neighbourValues.length > 0
          ? neighbourValues.reduce((sum, v) => sum + v, 0) / neighbourValues.length
          : value;
      switch (operator) {
        case 'invert':
          return round === 0 ? 1 - value : value;
        case 'clear':
          return 0;
        case 'fill':
          return 1;
        case 'blur':
          return clamp(value + (average - value) * 0.5, 0, 1);
        case 'sharpen':
          return clamp(value + (value - average) * 0.5, 0, 1);
        case 'expand':
          return Math.max(value, ...neighbourValues, 0);
        case 'contract':
          return Math.min(value, ...neighbourValues, 1);
        default:
          return value;
      }
    });
  }
  return syncMultiresAfterEdit(result);
}

export type SculptFaceSetOperator = 'byNormals' | 'randomColors' | 'clear' | 'expand' | 'shrink';

/** Face-set assignment: by dominant normal axis (6 sets), seeded
 * random sets, clear, and grow/shrink of the active set across
 * face adjacency. */
export function applySculptFaceSetOperator(
  mesh: BlenderMesh,
  operator: SculptFaceSetOperator,
  options: { seed?: number; count?: number; activeId?: number } = {},
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = result.sculpt as SculptData;
  if (operator === 'clear') {
    data.faceSets = data.faceSets.map(() => 0);
    return syncMultiresAfterEdit(result);
  }
  if (operator === 'byNormals') {
    data.faceSets = result.faces.map((face) => {
      const n = faceNormal(result, face);
      const axis = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])].indexOf(
        Math.max(Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])),
      );
      return axis * 2 + ((n[axis] as number) >= 0 ? 1 : 2);
    });
    return syncMultiresAfterEdit(result);
  }
  if (operator === 'randomColors') {
    let state = (options.seed ?? 1) >>> 0 || 1;
    const count = Math.max(1, Math.min(64, Math.round(options.count ?? 8)));
    data.faceSets = data.faceSets.map(() => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return 1 + Math.floor((state / 4294967296) * count);
    });
    return syncMultiresAfterEdit(result);
  }
  // expand / shrink across shared edges
  const activeId = Math.max(1, Math.round(options.activeId ?? 1));
  const edgeFaces = new Map<string, number[]>();
  result.faces.forEach((face, faceIndex) => {
    for (let i = 0; i < face.length; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % face.length] as number;
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      edgeFaces.set(key, [...(edgeFaces.get(key) ?? []), faceIndex]);
    }
  });
  const adjacent = result.faces.map(() => new Set<number>());
  for (const faces of edgeFaces.values()) {
    for (const f of faces) for (const g of faces) if (f !== g) adjacent[f]?.add(g);
  }
  const before = [...data.faceSets];
  data.faceSets = before.map((id, i) => {
    const neighbourIds = [...(adjacent[i] ?? [])].map((n) => before[n] as number);
    if (operator === 'expand') {
      return id !== activeId && neighbourIds.includes(activeId) ? activeId : id;
    }
    return id === activeId && neighbourIds.some((n) => n !== activeId) ? 0 : id;
  });
  return syncMultiresAfterEdit(result);
}

export interface SculptStatistics {
  vertexCount: number;
  faceCount: number;
  maskedVertices: number;
  maskCoverage: number;
  faceSetCount: number;
  paintedVertices: number;
}

export function sculptStatistics(mesh: BlenderMesh): SculptStatistics {
  const data = sculptDataOf(mesh);
  const masked = data.mask.filter((v) => v > 0.01).length;
  return {
    vertexCount: mesh.vertices.length,
    faceCount: mesh.faces.length,
    maskedVertices: masked,
    maskCoverage: mesh.vertices.length ? masked / mesh.vertices.length : 0,
    faceSetCount: new Set(data.faceSets.filter((id) => id > 0)).size,
    paintedVertices: data.colors.filter((c) => c[0] < 0.99 || c[1] < 0.99 || c[2] < 0.99).length,
  };
}
