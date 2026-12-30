import type { SheetCustomProperty, SheetWorkbook } from './sheet-model';
import { columnLetters } from './sheet-model';

/**
 * Workbook file checks (.agents/requirements/sheet-workbook-file.md): Inspect
 * Document, Check Accessibility, Check Compatibility, personal-info
 * removal and custom-property validation. Pure functions over the
 * workbook model; the server runs them (sheet.inspect etc.).
 */

export interface SheetFileFinding {
  kind: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  location?: string;
}

export const PERSONAL_FIELDS = ['author', 'lastModifiedBy', 'company', 'manager'] as const;

/** Functions introduced after Excel 2007 (unsupported in .xls-era files). */
export const MODERN_FUNCTIONS = [
  'XLOOKUP',
  'XMATCH',
  'IFS',
  'SWITCH',
  'TEXTJOIN',
  'MAXIFS',
  'MINIFS',
  'CONCAT',
  'TEXTBEFORE',
  'TEXTAFTER',
  'LET',
  'LAMBDA',
  'FILTER',
  'SORT',
  'UNIQUE',
  'SEQUENCE',
  'RANDARRAY',
];
