import type { SheetFormatPatch } from '@dockflow/lib/sheet/sheet-format';
import { builtinStyles } from '@dockflow/lib/sheet/sheet-styles-builtin-styles';
import { tableGallery } from '@dockflow/lib/sheet/sheet-styles-table-gallery';

/**
 * Home Styles engine (slice 12, .agents/requirements/sheet-styles.md): Excel
 * built-in cell styles, custom styles / built-in overrides on the
 * workbook, merge-from-workbook, and the Format-as-Table gallery
 * (Light/Medium/Dark) + custom table styles. Pure over SheetWorkbook;
 * application goes through the slice-11 formatting engine.
 */

export interface CellStyleEntry {
  name: string;
  category: string;
  builtin: boolean;
  /** True when a workbook override replaces the built-in definition. */
  overridden: boolean;
  patch: SheetFormatPatch;
  protection?: { locked?: boolean | undefined; hidden?: boolean | undefined } | undefined;
}

export const ACCENTS = ['#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];

/** Built-in cell-style type scale (pt), shared by this catalogue and
 * sheet-cell-style-catalogue.ts so Title/Heading sizes cannot drift. */
export const SHEET_STYLE_FONT_SIZE = { title: 18, heading1: 15, heading2: 13 } as const;

export const BUILTIN_CELL_STYLES = builtinStyles();

export const BORDER_STYLE_BY_CODE: Record<
  number,
  NonNullable<SheetFormatPatch['border']>['style']
> = {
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

// --- Table styles -----------------------------------------------------------

export interface TableStyleEntry {
  id: string;
  name: string;
  kind: 'light' | 'medium' | 'dark' | 'custom';
  headerFill: string;
  headerColor: string;
  bandFill: string;
  totalFill?: string | undefined;
}

export const TABLE_ACCENTS = [
  '#000000',
  '#4472c4',
  '#ed7d31',
  '#a5a5a5',
  '#ffc000',
  '#5b9bd5',
  '#70ad47',
  '#264478',
  '#7f6000',
  '#375623',
  '#833c00',
];

export const BUILTIN_TABLE_STYLES = tableGallery();

export interface TableStyleOptions {
  headerRow?: boolean | undefined;
  totalRow?: boolean | undefined;
  bandedRows?: boolean | undefined;
  bandedColumns?: boolean | undefined;
  firstColumn?: boolean | undefined;
  lastColumn?: boolean | undefined;
  filterButtons?: boolean | undefined;
}

export { applyTableStyle } from '@dockflow/lib/sheet/apply-table-style';
export { deleteTableStyle } from '@dockflow/lib/sheet/delete-table-style';
export { applyCellStyle } from '@dockflow/lib/sheet/sheet-styles-apply-cell-style';
export { deleteCellStyle } from '@dockflow/lib/sheet/sheet-styles-delete-cell-style';
export { duplicateCellStyle } from '@dockflow/lib/sheet/sheet-styles-duplicate-cell-style';
export { mergeCellStyles } from '@dockflow/lib/sheet/sheet-styles-merge-cell-styles';
export { upsertCellStyle } from '@dockflow/lib/sheet/sheet-styles-upsert-cell-style';
export { upsertTableStyle } from '@dockflow/lib/sheet/upsert-table-style';
