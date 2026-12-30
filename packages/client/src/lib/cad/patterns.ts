import type { CadMirrorFace, CadPatternComputeType, CadPatternTargetType } from '../cad-types';

export type { CadMirrorFace, CadPatternComputeType, CadPatternTargetType };

export type Vec3 = [number, number, number];

export const PATTERN_TYPES = ['rectangular', 'circular', 'path'] as const;

export const SPACING_TYPES = ['spacing', 'extent'] as const;

export const ORIENTATIONS = ['tangent', 'fixed'] as const;

export const TARGET_TYPES: CadPatternTargetType[] = ['feature', 'body', 'component'];

export const COMPUTE_TYPES: CadPatternComputeType[] = ['optimised', 'identical', 'adjust'];

export const MIRROR_FACES: CadMirrorFace[] = ['top', 'bottom', 'front', 'back', 'left', 'right'];

export const ORIGIN_NORMALS: Record<string, Vec3> = {
  XY: [0, 0, 1],
  XZ: [0, 1, 0],
  YZ: [1, 0, 0],
};

export const FACE_NORMALS: Record<CadMirrorFace, Vec3> = {
  top: [0, 0, 1],
  bottom: [0, 0, -1],
  front: [0, -1, 0],
  back: [0, 1, 0],
  left: [-1, 0, 0],
  right: [1, 0, 0],
};

export interface ResolvedMirror {
  source: 'arbitrary' | 'face' | 'origin';
  planePoint: Vec3 | null;
  planeNormal: Vec3;
  face: CadMirrorFace | null;
  targetType: CadPatternTargetType;
  warnings: string[];
}

export interface PatternInstance {
  index: number;
  translation: Vec3;
  rotationAxis: Vec3 | null;
  rotationAngleDeg: number;
  suppressed: boolean;
}

export interface ResolvedPattern {
  patternType: (typeof PATTERN_TYPES)[number];
  spacingType: (typeof SPACING_TYPES)[number];
  orientation: (typeof ORIENTATIONS)[number];
  targetType: CadPatternTargetType;
  computeType: CadPatternComputeType;
  instances: PatternInstance[];
  /** Instances actually placed (original included, suppressed excluded). */
  placedCount: number;
  warnings: string[];
}
