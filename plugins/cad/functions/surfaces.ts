import type {
  CadExtendEdge,
  CadExtendType,
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadTrimKeepSide,
  CadTrimTool,
} from './cad-types';

export type {
  CadExtendEdge,
  CadExtendType,
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadTrimKeepSide,
  CadTrimTool,
};

export type Vec3 = [number, number, number];

export const SURFACE_KINDS = [
  'sweepSurface',
  'patch',
  'ruledSurface',
  'trimSurface',
  'untrimSurface',
  'extendSurface',
] as const;

export const SWEEP_ORIENTATIONS = ['tangent', 'fixed'] as const;

export const EDGE_CONDITIONS: CadPatchEdgeCondition[] = ['g0', 'g1', 'g2'];

export const RULED_DIRECTION_TYPES: CadRuledDirectionType[] = ['normal', 'tangent', 'sweep'];

export const TRIM_TOOLS: CadTrimTool[] = ['curve', 'sketch', 'face', 'plane'];

export const TRIM_KEEP_SIDES: CadTrimKeepSide[] = ['inside', 'outside', 'both'];

export const EXTEND_TYPES: CadExtendType[] = ['natural', 'linear'];

export const EXTEND_EDGES: CadExtendEdge[] = ['north', 'south', 'east', 'west'];

export const TRIM_FACES = ['top', 'bottom', 'front', 'back', 'left', 'right'] as const;

export interface ResolvedSweepSurface {
  profile: Vec3[];
  path: Vec3[];
  rails: Vec3[][];
  orientation: (typeof SWEEP_ORIENTATIONS)[number];
  sections: Vec3[][];
  warnings: string[];
}

export interface ResolvedPatch {
  boundary: Vec3[];
  edgeConditions: CadPatchEdgeCondition[];
  guides: Vec3[][];
  guidePoints: Vec3[];
  centre: Vec3;
  /** Signed boundary loop area projected on its dominant plane. */
  loopArea: number;
  warnings: string[];
}

export interface ResolvedRuled {
  directionType: CadRuledDirectionType;
  /** Correspondence pairs [on edgeA, on edgeB] the rulings join. */
  rulings: Array<[Vec3, Vec3]>;
  edgeA: Vec3[];
  edgeB: Vec3[];
  warnings: string[];
}

export interface ResolvedTrim {
  tool: CadTrimTool;
  keepSide: CadTrimKeepSide;
  curve: Vec3[];
  face: (typeof TRIM_FACES)[number] | null;
  planePoint: Vec3;
  planeNormal: Vec3;
  warnings: string[];
}

export const EXTEND_DIRECTIONS: Record<CadExtendEdge, Vec3> = {
  east: [1, 0, 0],
  west: [-1, 0, 0],
  north: [0, 1, 0],
  south: [0, -1, 0],
};

export interface ResolvedExtend {
  edge: CadExtendEdge;
  edgePoints: Vec3[];
  extensionType: CadExtendType;
  direction: Vec3;
  /** Effective extension distance (toPoint resolved when present). */
  distance: number;
  warnings: string[];
}
export { cleanPolyline } from './clean-polyline';
export { patchRingBlend } from './patch-ring-blend';
export { resamplePolyline } from './resample-polyline';
export { resolveExtend } from './resolve-extend';
export { resolvePatch } from './resolve-patch';
export { resolveRuled } from './resolve-ruled';
export { resolveSweepSurface } from './resolve-sweep-surface';
export { resolveTrim } from './resolve-trim';
export { samplePolyline } from './sample-polyline';
export { surfaceCatalogue } from './surfaces-surface-catalogue';
export { sweepSections } from './sweep-sections';
