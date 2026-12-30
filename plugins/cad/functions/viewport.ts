import { normalize } from './normalize';
import type {
  CadCameraPose,
  CadDisplayStyle,
  CadNamedView,
  CadSelectionFilter,
  CadStandardView,
  CadVec3,
} from './viewport-types';

export type {
  CadCameraPose,
  CadDisplayStyle,
  CadNamedView,
  CadSelectionFilter,
  CadStandardView,
  CadVec3,
  CadViewportState,
} from './viewport-types';

export const CAD_STANDARD_VIEWS: CadStandardView[] = [
  'front',
  'back',
  'left',
  'right',
  'top',
  'bottom',
  'isometric',
  'home',
];

export const CAD_DISPLAY_STYLES: CadDisplayStyle[] = [
  'shaded',
  'shaded-edges',
  'wireframe',
  'wireframe-hidden',
];

export const CAD_SELECTION_FILTERS: CadSelectionFilter[] = [
  'bodies',
  'faces',
  'edges',
  'vertices',
  'sketches',
  'components',
  'joints',
];

export const HOME_POSE: CadCameraPose = {
  direction: normalize([0.55, -0.68, 0.49]),
  up: [0, 0, 1],
  target: [0, 0, 0],
  distance: 180,
};

export const COLOUR = /^#[0-9a-f]{6}$/i;

export interface CadBounds {
  min: CadVec3;
  max: CadVec3;
  centre: CadVec3;
  size: CadVec3;
  diagonal: number;
}

export type CadNamedViewOp =
  | { op: 'save'; id: string; name: string; workspace?: CadNamedView['workspace'] | undefined }
  | { op: 'update'; id: string }
  | { op: 'delete'; id: string }
  | { op: 'recall'; id: string }
  | { op: 'set-home' };

export type CadVisibilityOp =
  | { op: 'hide'; ids: string[] }
  | { op: 'show'; ids: string[] }
  | { op: 'isolate'; ids: string[]; allIds: string[] }
  | { op: 'show-all' }
  | { op: 'invert'; allIds: string[] };

export interface CadProjectedPoint {
  id: string;
  x: number;
  y: number;
  /** Extent radius in screen units (crossing = intersects). */
  radius?: number;
}

export type CadSelectionSetOp =
  | { op: 'save'; id: string; name: string; memberIds: string[] }
  | { op: 'add'; id: string; memberIds: string[] }
  | { op: 'remove'; id: string; memberIds: string[] }
  | { op: 'delete'; id: string };

/** Deterministic component colour cycling palette. */
export const CAD_CYCLE_COLOURS: [string, ...string[]] = [
  '#60a5fa',
  '#f87171',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#f472b6',
  '#22d3ee',
  '#a3e635',
  '#fb923c',
  '#94a3b8',
];

export interface CadMeshInspect {
  bounds: CadBounds | null;
  centreOfMass: CadVec3 | null;
  surfaceArea: number;
  volume: number;
  triangleCount: number;
  /** Mean |normal·pull| draft classification counts. */
  draft: { positive: number; neutral: number; negative: number };
  thicknessEstimate: number | null;
}
export { applyClickSelection } from './apply-click-selection';
export { applyNamedViewOp } from './apply-named-view-op';
export { applySelectionSetOp } from './apply-selection-set-op';
export { applyVisibilityOp } from './apply-visibility-op';
export { boxSelect } from './box-select';
export { cycleColour } from './cycle-colour';
export { cycleHit } from './cycle-hit';
export { defaultCadViewport } from './default-cad-viewport';
export { filterTreeNames } from './filter-tree-names';
export { fitPose } from './fit-pose';
export { focalToFov } from './focal-to-fov';
export { gridSpacingForDistance } from './grid-spacing-for-distance';
export { inspectMesh } from './inspect-mesh';
export { interferenceVolume } from './interference-volume';
export { lookAtPose } from './look-at-pose';
export { measureAngle } from './measure-angle';
export { measureDistance } from './measure-distance';
export { meshBounds } from './mesh-bounds';
export { minDistanceBetween } from './min-distance-between';
export { normalizeCadViewport } from './normalize-cad-viewport';
export { sectionAnalysis } from './section-analysis';
export { standardViewPose } from './standard-view-pose';
export { viewCubePose } from './view-cube-pose';
