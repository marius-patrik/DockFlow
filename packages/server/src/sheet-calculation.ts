import type { SheetCalculation } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { CellValue } from './sheet-calc';

/**
 * Formulas > Calculation (slice 19, .agents/requirements/sheet-calculation.md):
 * calculation options, Calculate Now / Sheet / full recalc, iterative
 * circular calculation, volatile + dirty tracking, dependency order
 * and external-link update policy. All processing server-side.
 */
export const VOLATILE_FUNCTIONS = [
  'NOW',
  'TODAY',
  'RAND',
  'RANDBETWEEN',
  'OFFSET',
  'INDIRECT',
  'CELL',
  'INFO',
] as const;

export interface FormulaCellRef {
  sheetId: string;
  sheet: string;
  row: number;
  col: number;
  ref: string;
  formula: string;
  stored: CellValue;
  volatile: boolean;
  dataTable: boolean;
}

export interface CalculationStatus {
  settings: SheetCalculation;
  formulaCells: number;
  /** Stored value differs from computed (or volatile): needs Calculate. */
  dirty: { sheet: string; ref: string; stored: CellValue; computed: CellValue }[];
  volatile: string[];
  dataTables: string[];
  circular: string[];
  externalLinks: string[];
  /** What opening the workbook does about external links. */
  externalLinkPrompt: 'update' | 'ask' | 'keepStored';
  dependencyLevels: number;
  needsCalculation: boolean;
}

export interface CalculationStats {
  scope: 'workbook' | 'sheet' | 'full';
  trigger: 'auto' | 'now';
  mode: SheetCalculation['mode'];
  formulaCells: number;
  calculated: number;
  changed: number;
  errors: { sheet: string; ref: string; error: string }[];
  volatile: number;
  skippedDataTables: number;
  circular: string[];
  iterations: number;
  converged: boolean;
  dependencyLevels: number;
  durationMs: number;
  cancelled: boolean;
}

export interface CalculateOptions {
  scope?: 'workbook' | 'sheet' | 'full' | undefined;
  sheetName?: string | undefined;
  /** auto = recalculation on edit (mode applies); now = Calculate Now. */
  trigger?: 'auto' | 'now' | undefined;
  signal?: AbortSignal | undefined;
  onProgress?: ((done: number, total: number) => void) | undefined;
}
