import type { CadSheetEdge, CadSheetMetalRule } from '../cad-types';

export const DEFAULT_SHEET_METAL_RULE: CadSheetMetalRule = {
  name: 'Steel 2 mm',
  material: 'mild steel',
  thickness: 2,
  bendRadius: 2,
  kFactor: 0.44,
  reliefShape: 'rectangular',
  reliefWidth: 0,
  reliefDepth: 2,
  density: 7.85,
};

/** Built-in rule library: material defaults shared across designs. */
export const SHEET_METAL_RULE_LIBRARY: CadSheetMetalRule[] = [
  DEFAULT_SHEET_METAL_RULE,
  {
    name: 'Steel 1 mm',
    material: 'mild steel',
    thickness: 1,
    bendRadius: 1,
    kFactor: 0.44,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 1,
    density: 7.85,
  },
  {
    name: 'Steel 3 mm',
    material: 'mild steel',
    thickness: 3,
    bendRadius: 3,
    kFactor: 0.44,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 3,
    density: 7.85,
  },
  {
    name: 'Stainless 1.5 mm',
    material: 'stainless steel',
    thickness: 1.5,
    bendRadius: 2.25,
    kFactor: 0.45,
    reliefShape: 'round',
    reliefWidth: 0,
    reliefDepth: 1.5,
    density: 7.9,
  },
  {
    name: 'Aluminium 2 mm',
    material: 'aluminium',
    thickness: 2,
    bendRadius: 2,
    kFactor: 0.38,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 2,
    density: 2.7,
  },
  {
    name: 'Aluminium 1 mm',
    material: 'aluminium',
    thickness: 1,
    bendRadius: 1,
    kFactor: 0.38,
    reliefShape: 'tear',
    reliefWidth: 0,
    reliefDepth: 1,
    density: 2.7,
  },
  {
    name: 'Copper 1 mm',
    material: 'copper',
    thickness: 1,
    bendRadius: 0.5,
    kFactor: 0.35,
    reliefShape: 'rectangular',
    reliefWidth: 0,
    reliefDepth: 1,
    density: 8.96,
  },
];

export interface CadBendAllowanceRow {
  angle: number;
  allowance: number;
  deduction: number;
  setback: number;
}

/** Hem fold angle per hem type (degrees from the base plane). */
export const HEM_ANGLES = { closed: 180, open: 180, teardrop: 225, rolled: 270 } as const;

export interface CadFlatBend {
  featureId: string;
  edge: CadSheetEdge;
  angle: number;
  bendRadius: number;
  thickness: number;
  allowance: number;
  deduction: number;
  /** Developed length this bend + leg adds beyond the trimmed base. */
  developed: number;
  direction: 'up' | 'down';
  /** Bend tangent line in flat-pattern coordinates. */
  line: [[number, number], [number, number]];
}

export interface CadFlatPattern {
  rule: CadSheetMetalRule;
  /** Blank outline polygon (flat coordinates, mm). */
  outline: Array<[number, number]>;
  bends: CadFlatBend[];
  extents: { width: number; height: number };
  area: number;
  /** Blank mass in grams (area × thickness × density). */
  massGrams: number;
  warnings: string[];
  allowanceTable: CadBendAllowanceRow[];
  dxf: string;
  bendTableCsv: string;
}

export interface BendSpec {
  featureId: string;
  edge: CadSheetEdge;
  angle: number;
  bendRadius: number;
  thickness: number;
  legStraight: number;
  reliefWidth: number;
}

export interface CadNestingResult {
  stockWidth: number;
  stockHeight: number;
  rotated: boolean;
  columns: number;
  rows: number;
  count: number;
  utilisationPercent: number;
  positions: Array<[number, number]>;
}
