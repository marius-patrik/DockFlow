import type { CellValue } from './sheet-calc';

/**
 * Formulas > Formula Auditing (slice 18, .agents/notes/requirements/sheet-audit.md):
 * trace precedents/dependents, error checking, circular-reference
 * detection, step evaluation and the Watch Window. All processing
 * server-side over the workbook model; ranges expand capped so a
 * whole-column reference cannot blow up the audit.
 */
export interface AuditCell {
  sheet: string;
  sheetId: string;
  row: number;
  col: number;
  ref: string;
  formula?: string | undefined;
  value: CellValue;
  error?: string | undefined;
  level: number;
}

export interface AuditFinding {
  sheet: string;
  ref: string;
  kind: 'error' | 'circular' | 'inconsistent' | 'numberAsText' | 'emptyReference';
  detail: string;
  formula?: string | undefined;
}

export const MAX_RANGE_CELLS = 1000;
