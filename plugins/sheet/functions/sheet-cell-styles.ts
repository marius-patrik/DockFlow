import type { SheetBorderStyle, SheetUnderline } from './sheet-format';
import type { SheetCellStyle, SheetCellStyleFormat } from './sheet-model';

/**
 * Home Styles cell-style engine (.agents/requirements/sheet-cell-styles.md).
 * Pure over SheetWorkbook; procedures run it server-side. One engine
 * serves both call shapes that grew up around it: the named-style
 * catalogue with assignment counts (`cellStyleCatalogue`, merge
 * `{ source }` -> `outcomes`) and the gallery list (`builtinCellStyles`
 * / `listCellStyles`, merge `{ sourceWorkbook }` ->
 * added/skipped/overwritten/renamed). Definitions materialise into
 * `workbook.cellStyles` on first use, assignments are workbook-level
 * "row,col" -> style name maps, applying materialises direct
 * formatting via the slice-11 engine, modifying re-materialises onto
 * assigned cells, and deleting keeps direct formatting (Excel
 * semantics). Writers mirror `format` and `patch`; readers take a
 * non-empty `format` and fall back to `patch`, so styles written by
 * the slice-12 engine (sheet-styles) read correctly here.
 */

export type { SheetCellStyle };

export const MAX_CELL_STYLES = 512;

export const MAX_STYLE_CELLS = 262_144;

export const ACCENT_COLORS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];

export const UNDERLINE_BY_CODE: Record<number, SheetUnderline> = {
  12: 'single',
  10: 'double',
  18: 'singleAccounting',
  19: 'doubleAccounting',
};

export const BORDER_BY_CODE: Record<number, SheetBorderStyle> = {
  1: 'thin',
  2: 'hair',
  3: 'dotted',
  4: 'dashed',
  5: 'dashDot',
  6: 'dashDotDot',
  7: 'double',
  8: 'medium',
  9: 'mediumDashed',
  10: 'mediumDashDot',
  11: 'mediumDashDotDot',
  12: 'slantDashDot',
  13: 'thick',
};

export const HORIZONTAL_BY_CODE: Record<number, SheetCellStyleFormat['horizontal']> = {
  1: 'left',
  2: 'center',
  3: 'right',
  4: 'justify',
  6: 'distributed',
};

export const VERTICAL_BY_CODE: Record<number, SheetCellStyleFormat['vertical']> = {
  1: 'top',
  2: 'middle',
  3: 'bottom',
};

export const HORIZONTAL_VALUES = [
  'left',
  'center',
  'right',
  'justify',
  'distributed',
  'fill',
  'centerContinuous',
] as const;

export const VERTICAL_VALUES = ['top', 'middle', 'bottom', 'justify', 'distributed'] as const;

export type BorderEdgeName = 'top' | 'right' | 'bottom' | 'left' | 'diagonalDown' | 'diagonalUp';

// Encoded border keys (tl_br/bl_tr are the wire names) -> patch edge names.
export const BORDER_EDGE_KEYS: ReadonlyArray<readonly [string, BorderEdgeName]> = [
  ['t', 'top'],
  ['r', 'right'],
  ['b', 'bottom'],
  ['l', 'left'],
  ['tl_br', 'diagonalDown'],
  ['bl_tr', 'diagonalUp'],
];

export type MergeCellStylesConflict = 'skip' | 'overwrite' | 'rename';

export interface MergeCellStylesOutcome {
  name: string;
  action: 'added' | 'skipped' | 'overwritten' | 'renamed';
  finalName?: string | undefined;
}

export interface MergeReport {
  outcomes: MergeCellStylesOutcome[];
  added: string[];
  skipped: string[];
  overwritten: string[];
  renamed: { from: string; to: string }[];
}

export { cellStyleFromSelection } from './cell-style-from-selection';
export { cellStyleCatalogue } from './sheet-cell-styles-cell-style-catalogue';
export { deleteCellStyle } from './sheet-cell-styles-delete-cell-style';
export { duplicateCellStyle } from './sheet-cell-styles-duplicate-cell-style';
export { mergeCellStyles } from './sheet-cell-styles-merge-cell-styles';
export { upsertCellStyle } from './sheet-cell-styles-upsert-cell-style';
