import type { Subpath, Vec } from './model';

export const UNIT_POINTS: Record<string, number> = {
  pt: 1,
  px: 0.75,
  pc: 12,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  '"': 72,
};

/** 3×3 reference point, row-major 0..8 (4 = centre). */
export type ReferencePoint = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type DialogTransform =
  | { kind: 'move'; dx: number; dy: number }
  | { kind: 'rotate'; angle: number }
  | { kind: 'reflect'; axis: 'horizontal' | 'vertical' | 'angle'; angle?: number | undefined }
  | { kind: 'scale'; scaleX: number; scaleY: number } // percent
  | { kind: 'shear'; angle: number; axis: 'horizontal' | 'vertical' };

export interface DialogTransformOptions {
  /** Alt-click pivot; defaults to the reference point of selection bounds. */
  pivot?: Vec | undefined;
  referencePoint?: ReferencePoint | undefined;
  copy?: boolean | undefined;
  scaleStrokes?: boolean | undefined;
  /** Transform fills/patterns/gradients with the object (default true). */
  transformFills?: boolean | undefined;
}

export interface SnapHint {
  axis: 'x' | 'y';
  position: number;
  kind: 'centre' | 'edge' | 'intersection';
  delta: number;
}

export type SpineEdit =
  | { kind: 'move-point'; index: number; to: Vec }
  | { kind: 'add-point'; at: Vec }
  | { kind: 'delete-point'; index: number }
  | { kind: 'set'; spine: Subpath[] };

export interface RepeatHandle {
  id: string;
  role: 'count' | 'radius' | 'angle' | 'spacing-x' | 'spacing-y' | 'axis' | 'offset';
  point: Vec;
  value: number;
}

export interface PuppetPin {
  from: Vec;
  to: Vec;
  depth?: number | undefined;
}
export { applyDialogTransform } from './apply-dialog-transform';
export { freeDistort } from './free-distort';
export { parseUnitExpression } from './parse-unit-expression';
export { puppetPinOrder } from './puppet-pin-order';
export { referencePointCoords } from './reference-point-coords';
