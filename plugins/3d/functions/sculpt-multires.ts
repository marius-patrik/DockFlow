import type { BlenderMesh, BlenderMultires, BlenderMultiresLevel, Vec3 } from './scene-types';

export const MULTIRES_MAX_LEVELS = 6;

export const MULTIRES_MAX_VERTICES = 200000;

export type MultiresSubdivisionType = BlenderMultires['subdivisionType'];

export type SculptMultiresOperator =
  | 'subdivide'
  | 'subdivideSimple'
  | 'deleteHigher'
  | 'deleteLower'
  | 'reshape'
  | 'applyBase'
  | 'rebuildSubdivisions'
  | 'unsubdivide'
  | 'setSculptLevel'
  | 'setPreviewLevel'
  | 'setRenderLevel';

export const SCULPT_MULTIRES_OPERATORS: SculptMultiresOperator[] = [
  'subdivide',
  'subdivideSimple',
  'deleteHigher',
  'deleteLower',
  'reshape',
  'applyBase',
  'rebuildSubdivisions',
  'unsubdivide',
  'setSculptLevel',
  'setPreviewLevel',
  'setRenderLevel',
];

export type SculptData = NonNullable<BlenderMesh['sculpt']>;

export interface Subdivided {
  level: BlenderMultiresLevel;
  /** Positions the subdivision alone produces (before displacement). */
  basePositions: Vec3[];
}

export interface SculptMultiresStatistics {
  hasMultires: boolean;
  levelCount: number;
  sculptLevel: number;
  previewLevel: number;
  renderLevel: number;
  subdivisionType: MultiresSubdivisionType;
  /** Vertex/face counts per level, base first. */
  levels: Array<{ vertices: number; faces: number }>;
}
export { applySculptMultiresOperator } from './apply-sculpt-multires-operator';
export { cloneMultires } from './clone-multires';
export { multiresOf } from './multires-of';
export { multiresStatistics } from './multires-statistics';
export { subdivideLevel } from './subdivide-level';
export { syncMultiresAfterEdit } from './sync-multires-after-edit';
