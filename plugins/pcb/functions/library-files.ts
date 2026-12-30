import type { SExpr } from './sexpr';
import type { SymbolDef } from './symbol-library';

export type {
  FootprintDef,
  FootprintGraphicDef,
  FootprintModelDef,
  FootprintPadDef,
} from './footprint-file';
export { parseFootprint } from './parse-footprint';
export { parsePrettyLibrary } from './parse-pretty-library';
export { serializeFootprint } from './serialize-footprint';
export { serializePrettyLibrary } from './serialize-pretty-library';

export interface SymbolLibraryFile {
  version: number;
  generator: string;
  symbols: SymbolDef[];
}

export const DRU_CONSTRAINT_TYPES = [
  'clearance',
  'creepage',
  'hole_clearance',
  'hole_size',
  'edge_clearance',
  'courtyard_clearance',
  'silk_clearance',
  'text_height',
  'text_thickness',
  'track_width',
  'annular_width',
  'via_diameter',
  'via_hole',
  'diff_pair_gap',
  'diff_pair_uncoupled',
  'length',
  'skew',
  'physical_clearance',
  'physical_hole_clearance',
  'hole_to_hole',
  'min_resolved_spokes',
  'solder_mask_expansion',
  'solder_paste_abs_margin',
  'solder_paste_rel_margin',
  'zone_connection',
  'disallow',
] as const;

export interface DruConstraint {
  type: string;
  min?: string | undefined;
  opt?: string | undefined;
  max?: string | undefined;
  value?: string | undefined; // zone_connection / disallow payload
}

export interface DruRule {
  name: string;
  condition: string;
  constraints: DruConstraint[];
  severity?: 'error' | 'warning' | 'ignore' | undefined;
}

export interface DruFile {
  version: number;
  rules: DruRule[];
}

export interface DruValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export const DIMENSION = /^-?\d+(?:\.\d+)?(?:mm|mil|in|um|nm)?$/;

export interface WorksheetItem {
  kind: 'line' | 'rect' | 'tbtext' | 'polygon' | 'bitmap';
  name: string;
  start: [number, number];
  end: [number, number];
  text?: string | undefined;
  fontSize?: [number | undefined, number];
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  justify?: string | undefined;
  repeat?: number | undefined;
  incrx?: number | undefined;
  incry?: number | undefined;
  comment: string;
  preserved: SExpr[];
}

export interface Worksheet {
  setup: Record<string, number>;
  items: WorksheetItem[];
}

export const PAPER_SIZES: Record<string, [number, number]> = {
  A5: [210, 148.5],
  A4: [297, 210],
  A3: [420, 297],
  A2: [594, 420],
  A1: [841, 594],
  A0: [1189, 841],
  Letter: [279.4, 215.9],
  Legal: [355.6, 215.9],
  Tabloid: [431.8, 279.4],
};

export interface TitleBlock {
  paper: string;
  portrait: boolean;
  title: string;
  date: string;
  revision: string;
  company: string;
  comments: string[];
}
