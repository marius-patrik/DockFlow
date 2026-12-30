import type {
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
} from './cad-types';

export type {
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
};

export type Vec3 = [number, number, number];

export const SURFACE_OPERATIONS = [
  'surfaceExtrude',
  'surfaceRevolve',
  'surfaceLoft',
  'surfaceSweep',
  'patch',
  'ruledSurface',
  'offsetSurface',
  'trimSurface',
  'extendSurface',
  'surfaceFillet',
  'surfaceChamfer',
  'splitSurface',
  'stitch',
  'unstitch',
  'reverseNormal',
  'thicken',
] as const;

export const PATCH_EDGE_CONDITIONS: CadPatchEdgeCondition[] = ['free', 'tangent', 'curvature'];

export const RULED_DIRECTION_TYPES: CadRuledDirectionType[] = ['normal', 'tangent', 'sweep'];

export const SURFACE_KEEPS: CadSurfaceKeep[] = ['positive', 'negative', 'both'];

export const SURFACE_EXTENSION_TYPES: CadSurfaceExtensionType[] = ['natural', 'linear'];

export const SURFACE_PLANES = ['XY', 'XZ', 'YZ'] as const;

export interface ResolvedSurface {
  kind: string;
  warnings: string[];
  [key: string]: unknown;
}

export interface ContinuityReport {
  grade: 'G0' | 'G1' | 'G2' | 'broken';
  gapMm: number;
  angleDeg: number;
  curvatureDelta: number;
  verdict: string;
}
export { continuityReport } from './continuity-report';
export { projectCurve } from './project-curve';
export { resolveSurface } from './resolve-surface';
export { silhouetteSplitLine } from './silhouette-split-line';
export { surfaceBrowser } from './surface-browser';
export { surfaceCatalogue } from './surface-surface-catalogue';
export { wrapCurve } from './wrap-curve';
export { zebraPlan } from './zebra-plan';
