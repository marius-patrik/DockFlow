import type { CadDesign, CadGenerativeMethod, CadGenerativeStudy } from '../cad-types';

export const GENERATIVE_METHODS: CadGenerativeMethod[] = [
  'additive',
  'milling-3axis',
  'milling-5axis',
  'casting',
  'die-casting',
  'unrestricted',
];

export type Vec3 = [number, number, number];

export interface GridIndex {
  coords: Array<[number, number, number]>;
  byCoord: Map<string, number>;
  counts: [number, number, number];
}

export interface GenerativeInput {
  mesh: { positions: number[]; indices: number[] };
  design: CadDesign;
  study: CadGenerativeStudy;
  /** Called after each outcome (job progress / cancellation). */
  onOutcome?: (done: number, total: number) => boolean;
}

export interface GenerativeOutcomeFilter {
  maxMassGrams?: number | undefined;
  materialId?: string | undefined;
  method?: CadGenerativeMethod | undefined;
  minSafetyFactor?: number | undefined;
}
