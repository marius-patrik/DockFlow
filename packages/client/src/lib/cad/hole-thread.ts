import type { CadThreadSpec } from '../cad-types';

const iso = (
  size: string,
  nominal: number,
  pitch: number,
  close: number,
  normal: number,
  free: number,
): CadThreadSize => ({
  size,
  nominal,
  pitch,
  tapDrill: nominal - pitch,
  clearance: { close, normal, free },
});

const inch = (size: string, nominalIn: number, tpi: number): CadThreadSize => {
  const nominal = nominalIn * 25.4;
  const pitch = 25.4 / tpi;
  return {
    size,
    nominal,
    pitch,
    tapDrill: nominal - pitch,
    clearance: { close: nominal * 1.05, normal: nominal * 1.1, free: nominal * 1.16 },
  };
};

const pipe = (size: string, nominal: number, tpi: number): CadThreadSize => {
  const pitch = 25.4 / tpi;
  return {
    size,
    nominal,
    pitch,
    tapDrill: nominal - pitch,
    clearance: { close: nominal * 1.03, normal: nominal * 1.06, free: nominal * 1.1 },
  };
};

export type { CadThreadSpec };

export type CadThreadStandard = CadThreadSpec['standard'];

export type CadHoleFit = 'none' | 'clearance' | 'tapped' | 'threaded';

export type CadHoleDepthType = 'distance' | 'through-all' | 'to-object';

export interface CadThreadSize {
  size: string;
  /** Major (nominal) diameter, mm. */
  nominal: number;
  /** Pitch, mm (25.4 / TPI for inch standards). */
  pitch: number;
  tapDrill: number;
  clearance: { close: number; normal: number; free: number };
}

export const THREAD_CATALOGUE: Record<CadThreadStandard, CadThreadSize[]> = {
  'iso-metric': [
    iso('M2', 2, 0.4, 2.2, 2.4, 2.6),
    iso('M2.5', 2.5, 0.45, 2.7, 2.9, 3.1),
    iso('M3', 3, 0.5, 3.2, 3.4, 3.6),
    iso('M4', 4, 0.7, 4.3, 4.5, 4.8),
    iso('M5', 5, 0.8, 5.3, 5.5, 5.8),
    iso('M6', 6, 1, 6.4, 6.6, 7),
    iso('M8', 8, 1.25, 8.4, 9, 10),
    iso('M10', 10, 1.5, 10.5, 11, 12),
    iso('M12', 12, 1.75, 13, 13.5, 14.5),
    iso('M16', 16, 2, 17, 17.5, 18.5),
    iso('M20', 20, 2.5, 21, 22, 23),
    iso('M24', 24, 3, 25, 26, 27),
  ],
  unc: [
    inch('#8-32', 0.164, 32),
    inch('#10-24', 0.19, 24),
    inch('1/4-20', 0.25, 20),
    inch('5/16-18', 0.3125, 18),
    inch('3/8-16', 0.375, 16),
    inch('1/2-13', 0.5, 13),
    inch('5/8-11', 0.625, 11),
    inch('3/4-10', 0.75, 10),
  ],
  unf: [
    inch('#10-32', 0.19, 32),
    inch('1/4-28', 0.25, 28),
    inch('5/16-24', 0.3125, 24),
    inch('3/8-24', 0.375, 24),
    inch('1/2-20', 0.5, 20),
    inch('5/8-18', 0.625, 18),
    inch('3/4-16', 0.75, 16),
  ],
  bsp: [
    pipe('G1/8', 9.728, 28),
    pipe('G1/4', 13.157, 19),
    pipe('G3/8', 16.662, 19),
    pipe('G1/2', 20.955, 14),
    pipe('G3/4', 26.441, 14),
    pipe('G1', 33.249, 11),
  ],
  npt: [
    pipe('1/8 NPT', 10.287, 27),
    pipe('1/4 NPT', 13.616, 18),
    pipe('3/8 NPT', 17.055, 18),
    pipe('1/2 NPT', 21.336, 14),
    pipe('3/4 NPT', 26.67, 14),
    pipe('1 NPT', 33.401, 11.5),
  ],
};

export const THREAD_CLASSES: Record<CadThreadStandard, string[]> = {
  'iso-metric': ['4H', '5H', '6H', '7H', '8H', '4g', '6e', '6f', '6g', '6h', '8g'],
  unc: ['1B', '2B', '3B', '1A', '2A', '3A'],
  unf: ['1B', '2B', '3B', '1A', '2A', '3A'],
  bsp: ['A', 'B'],
  npt: ['standard'],
};

export interface ResolvedThread {
  spec: Required<Pick<CadThreadSpec, 'standard' | 'size'>> & CadThreadSpec;
  nominal: number;
  pitch: number;
  /** Internal-thread minor diameter (basic profile). */
  minor: number;
  tapDrill: number;
  clearance: { close: number; normal: number; free: number };
  tapered: boolean;
  warnings: string[];
}

export interface HolePlanInput {
  position: [number, number];
  diameter: number;
  depth: number;
  throughAll?: boolean | undefined;
  fit?: CadHoleFit | undefined;
  clearanceGrade?: 'close' | 'normal' | 'free' | undefined;
  thread?: CadThreadSpec | undefined;
  depthType?: CadHoleDepthType | undefined;
  targetZ?: number | undefined;
  placements?: Array<[number, number]> | undefined;
  concentric?: { centre: [number, number]; radius: number; count: number } | undefined;
}

export interface HolePlan {
  centres: Array<[number, number]>;
  /** Effective cut diameter after fit resolution. */
  diameter: number;
  depthType: CadHoleDepthType;
  callout?: string | undefined;
  thread?: ResolvedThread | undefined;
  warnings: string[];
}
