export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export type AlignMode = 'left' | 'centre-x' | 'right' | 'top' | 'centre-y' | 'bottom';

export interface TransformEachOptions {
  dx?: number | undefined;
  dy?: number | undefined;
  scaleX?: number | undefined; // percent, 100 = unchanged
  scaleY?: number | undefined;
  rotate?: number | undefined; // degrees
  reflectX?: boolean | undefined;
  reflectY?: boolean | undefined;
  random?: boolean | undefined;
  seed?: number | undefined;
}
export { addAnchorPoints } from './add-anchor-points';
export { alignNodes } from './align-nodes';
export { applyMatrix } from './apply-matrix';
export { averageAnchors } from './average-anchors';
export { cleanUpNodes } from './clean-up-nodes';
export { distributeNodes } from './distribute-nodes';
export { fitAnchors } from './fit-anchors';
export { identityMatrix } from './identity-matrix';
export { joinNodes } from './join-nodes';
export { makeCompoundPath } from './make-compound-path';
export { multiplyMatrix } from './multiply-matrix';
export { reflectMatrix } from './reflect-matrix';
export { releaseCompoundPath } from './release-compound-path';
export { reverseSubpaths } from './reverse-subpaths';
export { rotateMatrix } from './rotate-matrix';
export { scaleMatrix } from './scale-matrix';
export { selectionCentre } from './selection-centre';
export { shearMatrix } from './shear-matrix';
export { simplifyPolyline } from './simplify-polyline';
export { simplifySubpaths } from './simplify-subpaths';
export { splitSegment } from './split-segment';
export { transformNode } from './transform-node';
export { translateMatrix } from './translate-matrix';
