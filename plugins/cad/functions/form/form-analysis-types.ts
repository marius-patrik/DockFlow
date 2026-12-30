import type {
  CadFormBody,
  CadFormDisplayMode,
  CadFormPrimitive,
  CadFormSelectionMode,
  CadFormSymmetry,
} from '../../cad-types';
import type { FormNet, FormState, Vec3 } from './form-types';
import type { validateForm } from './validate-form';

export interface FormAnalysis {
  vertexCount: number;
  faceCount: number;
  edgeCount: number;
  closed: boolean;
  boundaryEdgeCount: number;
  starPoints: number[];
  tJunctions: Array<{ vertex: number; edge: [number, number] }>;
  selfIntersections: Array<[number, number]>;
  area: number;
  volume: number;
  bbox: { min: Vec3; max: Vec3 };
  creaseCount: number;
  warnings: string[];
}

export interface ResolvedForm {
  primitive: CadFormPrimitive;
  displayMode: CadFormDisplayMode;
  selectionMode: CadFormSelectionMode;
  net: FormNet;
  smooth: { vertexCount: number; faceCount: number };
  analysis: FormAnalysis;
  state: FormState;
  warnings: string[];
  /** Body-model resolution (present for body features; derived otherwise). */
  body: CadFormBody;
  finish: 'solid' | 'surface';
  thickenMm: number;
  subdivision: number;
  symmetry: CadFormSymmetry | null;
  validation: ReturnType<typeof validateForm>;
}
