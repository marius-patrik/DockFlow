/** Part 1 of 3 — split from ../sculpt.ts; entry re-exports all parts. */

import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/part-01';
import { cloneMultires, multiresOf } from '@/lib/blender/sculpt-multires';
import type { SculptStrokeMethod } from '@/lib/blender/sculpt-stroke';
import {
  type BrushTexture,
  defaultBrushTexture,
  normalizeBrushTexture,
} from '@/lib/blender/sculpt-texture';
import { faceNormal, meshEdges } from '../mesh-geometry';
import { multiresOf } from '../sculpt-multires';
import { defaultBrushTexture } from '../sculpt-texture';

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
  | 'elasticDeform'
  | 'pose'
  | 'boundary'
  | 'cloth'
  | 'multiplaneScrape'
  | 'simplify'
  | 'topology'
  | 'plane'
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
  falloffCurve?: number[] | undefined;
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
  /** Radial symmetry copies around radialAxis (1 = off, slice 16). */
  radialCount?: number | undefined;
  radialAxis?: 0 | 1 | 2 | undefined;
  /** Tile symmetry spacing per axis; 0 disables that axis. Dabs
   * repeat at ±spacing on each enabled axis (slice 16). */
  tileOffsets?: Vec3 | undefined;
  /** Pose brush mode + IK segment count (falloff steps). */
  poseMode?: 'rotate' | 'scale' | 'squash' | undefined;
  poseSegments?: number | undefined;
  /** Cloth brush/filter simulation settings. */
  /** Stroke method (slice 18): space resample, airbrush timed dabs,
   * anchored single dab scaled by drag, line, curve (Catmull-Rom). */
  strokeMethod?: SculptStrokeMethod | undefined;
  /** 0..1 seeded tangent-plane dab offset (fraction of radius). */
  jitter?: number | undefined;
  /** Lazy-mouse lag distance in object units; 0 disables. */
  lazyRadius?: number | undefined;
  /** 0..1 falloff flattening (hard brush edge). */
  hardness?: number | undefined;
  /** Detail size for simplify (collapse below) / topology (split
   * above) brushes. */
  detailSize?: number | undefined;
  /** Symmetry lock per axis: vertices may not cross that plane. */
  symmetryLock?: [boolean, boolean, boolean] | undefined;
  /** Pressure drives strength (default) / radius. */
  pressureStrength?: boolean | undefined;
  pressureRadius?: boolean | undefined;
  /** Jitter seed; same seed replays the same stroke. */
  seed?: number | undefined;
  /** Texture mask multiplying brush weight (slice 19). */
  texture?: BrushTexture | undefined;
  /** Radius for averaging the dab normal over nearby vertices;
   * 0 uses the dab normal as sampled (slice 19). */
  normalRadius?: number | undefined;
  /** 0..1 stroke stabilizer: exponential smoothing of the input
   * polyline before dab generation (slice 19). */
  stabilizer?: number | undefined;
  /** Pressure response curve values at pressure 0..1, linearly
   * interpolated (slice 19). */
  pressureCurve?: number[] | undefined;
  clothMass?: number | undefined;
  clothDamping?: number | undefined;
  clothGravity?: number | undefined;
}

export interface SculptDab {
  co: Vec3;
  normal: Vec3;
  pressure: number;
  /** Drag delta since the previous sample (grab-family brushes). */
  /** Sample timestamp in ms (airbrush stroke method). */
  time?: number | undefined;
  /** Radius multiplier for this dab (anchored stroke). */
  radiusScale?: number | undefined;
  delta?: Vec3 | undefined;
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
  'elasticDeform',
  'pose',
  'boundary',
  'cloth',
  'multiplaneScrape',
  'simplify',
  'topology',
  'plane',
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
    radialCount: 1,
    radialAxis: 1,
    tileOffsets: [0, 0, 0],
    poseMode: 'rotate',
    poseSegments: 1,
    clothMass: 1,
    clothDamping: 0.5,
    clothGravity: 1,
    strokeMethod: 'space',
    jitter: 0,
    lazyRadius: 0,
    hardness: 0,
    detailSize: 0.05,
    symmetryLock: [false, false, false],
    pressureStrength: true,
    pressureRadius: false,
    seed: 1,
    texture: defaultBrushTexture(),
    normalRadius: 0,
    stabilizer: 0,
    pressureCurve: [0, 0.25, 0.5, 0.75, 1],
  };
}

export const clampSculptValue = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
export const clamp = clampSculptValue;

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
    radialCount: Math.max(1, Math.min(64, Math.round(brush.radialCount ?? 1))),
    radialAxis: brush.radialAxis === 0 || brush.radialAxis === 2 ? brush.radialAxis : 1,
    tileOffsets: [0, 1, 2].map((axis) =>
      clamp(Math.abs(brush.tileOffsets?.[axis] ?? 0), 0, 1000),
    ) as Vec3,
    poseMode: brush.poseMode === 'scale' || brush.poseMode === 'squash' ? brush.poseMode : 'rotate',
    poseSegments: Math.max(1, Math.min(16, Math.round(brush.poseSegments ?? 1))),
    clothMass: clamp(brush.clothMass ?? 1, 0.01, 100),
    clothDamping: clamp(brush.clothDamping ?? 0.5, 0, 1),
    clothGravity: clamp(brush.clothGravity ?? 1, -10, 10),
    strokeMethod: ['space', 'airbrush', 'anchored', 'line', 'curve'].includes(
      brush.strokeMethod ?? 'space',
    )
      ? (brush.strokeMethod as SculptStrokeMethod)
      : 'space',
    jitter: clamp(brush.jitter ?? 0, 0, 1),
    lazyRadius: clamp(brush.lazyRadius ?? 0, 0, 100),
    hardness: clamp(brush.hardness ?? 0, 0, 1),
    detailSize: clamp(brush.detailSize ?? 0.05, 0.0001, 10),
    symmetryLock: [
      brush.symmetryLock?.[0] === true,
      brush.symmetryLock?.[1] === true,
      brush.symmetryLock?.[2] === true,
    ],
    pressureStrength: brush.pressureStrength !== false,
    pressureRadius: brush.pressureRadius === true,
    seed: Math.round(brush.seed ?? 1),
    texture: normalizeBrushTexture(brush.texture),
    normalRadius: clamp(brush.normalRadius ?? 0, 0, 100),
    stabilizer: clamp(brush.stabilizer ?? 0, 0, 1),
    pressureCurve: brush.pressureCurve?.slice(0, 32).map((v) => clamp(v, 0, 1)),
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

export type SculptData = NonNullable<BlenderMesh['sculpt']>;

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
  const hiddenFaces = mesh.faces.map((_, i) => data?.hiddenFaces?.[i] === true);
  return {
    mask,
    faceSets,
    colors,
    hiddenFaces,
    ...(multires ? { multires: cloneMultires(multires) } : {}),
  };
}

export function cloneSculptMesh(mesh: BlenderMesh): BlenderMesh {
  return {
    vertices: mesh.vertices.map((v) => [...v] as Vec3),
    faces: mesh.faces.map((f) => [...f]),
    shadeSmooth: mesh.shadeSmooth,
    sculpt: sculptDataOf(mesh),
    // Paint data (slice 17) rides along every sculpt clone so weight
    // groups/palettes survive sculpt operators; paint.ts owns the
    // alignment repair, here lengths are preserved as-is.
    ...(mesh.paint
      ? {
          paint: {
            vertexGroups: mesh.paint.vertexGroups.map((group) => ({
              name: group.name,
              weights: mesh.vertices.map((_, i) => clamp(group.weights[i] ?? 0, 0, 1)),
              ...(group.locked ? { locked: true } : {}),
            })),
            ...(mesh.paint.activeGroup ? { activeGroup: mesh.paint.activeGroup } : {}),
            palettes: mesh.paint.palettes.map((palette) => ({
              name: palette.name,
              colors: palette.colors.map((c) => [...c] as Vec3),
            })),
          },
        }
      : {}),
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

export function neighborLists(mesh: BlenderMesh): number[][] {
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

export function mirroredDabs(dab: SculptDab, symmetry: [boolean, boolean, boolean]): SculptDab[] {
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

/** Rotate a vector around a coordinate axis (radial symmetry). */
export function rotateAroundAxis(v: Vec3, axis: number, angle: number): Vec3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const [a, b] = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1];
  const out = [...v] as Vec3;
  out[a] = (v[a] as number) * cos - (v[b] as number) * sin;
  out[b] = (v[a] as number) * sin + (v[b] as number) * cos;
  return out;
}

/** All symmetry copies of a dab: mirror × radial × tile (slice 16).
 * Radial rotates position/normal/delta around the chosen axis
 * through the origin; tile repeats at ±spacing per enabled axis. */
export function symmetryDabs(dab: SculptDab, brush: SculptBrush): SculptDab[] {
  let variants = mirroredDabs(dab, brush.symmetry);
  const radial = brush.radialCount ?? 1;
  if (radial > 1) {
    const axis = brush.radialAxis ?? 1;
    variants = variants.flatMap((variant) =>
      Array.from({ length: radial }, (_, k) => {
        if (k === 0) return variant;
        const angle = (k / radial) * Math.PI * 2;
        return {
          ...variant,
          co: rotateAroundAxis(variant.co, axis, angle),
          normal: rotateAroundAxis(variant.normal, axis, angle),
          delta: variant.delta ? rotateAroundAxis(variant.delta, axis, angle) : undefined,
        };
      }),
    );
  }
  const tile = brush.tileOffsets ?? [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const spacing = tile[axis] as number;
    if (spacing <= 0) continue;
    variants = variants.flatMap((variant) =>
      [-1, 0, 1].map((step) => {
        if (step === 0) return variant;
        const co = [...variant.co] as Vec3;
        co[axis] = (co[axis] as number) + step * spacing;
        return { ...variant, co };
      }),
    );
  }
  return variants.slice(0, 4096);
}

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Map raw pen pressure through the brush pressure curve. */
export function sculptPressureResponse(brush: SculptBrush, pressure: number): number {
  const curve = brush.pressureCurve;
  const x = clamp(pressure, 0, 1);
  if (!curve || curve.length === 0) return x;
  if (curve.length === 1) return curve[0] as number;
  const pos = x * (curve.length - 1);
  const i = Math.min(curve.length - 2, Math.floor(pos));
  const f = pos - i;
  return (curve[i] as number) * (1 - f) + (curve[i + 1] as number) * f;
}

/** Exponential stroke stabilizer: each sample chases the raw
 * input, lagging by `stabilizer` (0 = raw, 1 = heavy lag). The
 * final sample is kept exact so strokes end where the pen lifts. */
export function stabilizeStroke(points: SculptDab[], stabilizer: number): SculptDab[] {
  const lag = clamp(stabilizer, 0, 1) * 0.9;
  if (lag <= 0 || points.length < 2) return points;
  const out: SculptDab[] = [];
  let current = points[0] as SculptDab;
  for (const point of points) {
    current = {
      ...point,
      co: [
        current.co[0] + (point.co[0] - current.co[0]) * (1 - lag),
        current.co[1] + (point.co[1] - current.co[1]) * (1 - lag),
        current.co[2] + (point.co[2] - current.co[2]) * (1 - lag),
      ],
    };
    out.push(current);
  }
  out[out.length - 1] = points[points.length - 1] as SculptDab;
  return out;
}
