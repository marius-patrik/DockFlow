import type { CadAlignFace, CadAxis, CadCombineOperation, CadToolShape } from '../cad-types';

export type { CadAlignFace, CadAxis, CadCombineOperation, CadToolShape };

export type Vec3 = [number, number, number];

export type BBox = { min: Vec3; max: Vec3 };

export const PULL_AXES: CadAxis[] = ['x', 'y', 'z'];

export const COMBINE_OPERATIONS: CadCombineOperation[] = ['join', 'cut', 'intersect'];

export const TOOL_SHAPES: CadToolShape[] = ['box', 'cylinder', 'sphere', 'cone', 'torus'];

export const ALIGN_FACES: CadAlignFace[] = ['min', 'max', 'centre'];

export interface ResolvedDraft {
  pullAxis: CadAxis;
  pullDirection: Vec3;
  angle: number;
  angle2: number;
  split: boolean;
  partingOffset: number | null;
  warnings: string[];
}

export interface ResolvedMove {
  translation: Vec3;
  pointToPoint: boolean;
  rotationAxis: CadAxis;
  rotationAngle: number;
  rotationPoint: Vec3;
  copy: boolean;
}

export interface ResolvedAlign {
  axis: CadAxis;
  face: CadAlignFace;
  target: number;
  translation: Vec3;
  warnings: string[];
}

export interface ResolvedCombine {
  operation: CadCombineOperation;
  toolShape: CadToolShape;
  toolSize: Vec3;
  toolOrigin: Vec3;
  keepTool: boolean;
  toolVolume: number;
  warnings: string[];
}
