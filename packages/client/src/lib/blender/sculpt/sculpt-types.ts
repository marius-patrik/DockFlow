import type { BlenderMesh, Vec3 } from '@/lib/blender/scene-types/object-types';
import type { SculptStrokeMethod } from '@/lib/blender/sculpt-stroke';
import type { BrushTexture } from '@/lib/blender/sculpt-texture';
import { clampSculptValue } from './clamp-sculpt-value';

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

export const clamp = clampSculptValue;

export type SculptData = NonNullable<BlenderMesh['sculpt']>;
