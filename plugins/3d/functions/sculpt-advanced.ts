import type { Vec3 } from './scene-types';

export type SculptMaskByOperator =
  'byCavity' | 'byNormal' | 'byFaceSet' | 'byColor' | 'sliceByMask' | 'box' | 'lasso';

export const SCULPT_MASK_BY_OPERATORS: SculptMaskByOperator[] = [
  'byCavity',
  'byNormal',
  'byFaceSet',
  'byColor',
  'sliceByMask',
  'box',
  'lasso',
];

export interface SculptMaskByOptions {
  /** Normal axis for byNormal (0/1/2) and minimum alignment 0..1. */
  axis?: number | undefined;
  threshold?: number | undefined;
  /** Face-set id for byFaceSet. */
  faceSetId?: number | undefined;
  /** Target colour for byColor; mask = closeness to it. */
  /** Region for box/lasso mask (slice 18). Box defaults to the
   * top half of the unit cube; lasso is a polygon projected along
   * normal. Inside gets value (default 1), outside 0; invert swaps. */
  min?: Vec3 | undefined;
  max?: Vec3 | undefined;
  polygon?: Vec3[] | undefined;
  normal?: Vec3 | undefined;
  invert?: boolean | undefined;
  value?: number | undefined;
  color?: Vec3 | undefined;
}

export type SculptHideOperator =
  'hideFaceSet' | 'hideBox' | 'hideLasso' | 'hideOtherFaceSets' | 'invertHidden' | 'showAll';

export const SCULPT_HIDE_OPERATORS: SculptHideOperator[] = [
  'hideFaceSet',
  'hideBox',
  'hideLasso',
  'hideOtherFaceSets',
  'invertHidden',
  'showAll',
];

export type SculptTrimMode = 'box' | 'plane' | 'projectLine';
export { applySculptHide } from './apply-sculpt-hide';
export { applySculptMaskBy } from './apply-sculpt-mask-by';
export { applySculptTrim } from './apply-sculpt-trim';
