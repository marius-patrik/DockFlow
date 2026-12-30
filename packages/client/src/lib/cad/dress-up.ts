import type { CadChamferMode, CadFaceSet, CadFilletMode, CadFilletStation } from '../cad-types';

export type { CadChamferMode, CadFaceSet, CadFilletMode, CadFilletStation };

export const FILLET_MODES: CadFilletMode[] = [
  'constant',
  'variable',
  'chord',
  'face',
  'full-round',
];

export const CHAMFER_MODES: CadChamferMode[] = ['equal', 'two-distance', 'distance-angle'];

export const FACE_SETS: CadFaceSet[] = ['top', 'bottom', 'side'];

export interface ResolvedFillet {
  mode: CadFilletMode;
  /** Base radius after chord resolution. */
  radius: number;
  /** Station law the kernel applies (empty = constant radius). */
  law: CadFilletStation[];
  faceSet: CadFaceSet;
  tangentChain: boolean;
  continuity: 'tangent' | 'curvature';
  radiusAtStart: number;
  radiusAtMiddle: number;
  radiusAtEnd: number;
  warnings: string[];
}

export interface ResolvedChamfer {
  mode: CadChamferMode;
  distance: number;
  distance2: number;
  /** Effective chamfer angle in degrees, atan(d2/d). */
  angleDeg: number;
  flip: boolean;
  tangentChain: boolean;
  warnings: string[];
}
