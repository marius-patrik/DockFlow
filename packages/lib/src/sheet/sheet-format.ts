import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

/**
 * Home Font / Alignment / Number formatting engine (slice 11,
 * .agents/requirements/sheet-format.md). Pure over SheetWorkbook; styles are
 * Univer IStyleData objects (flat ht/vt/tb), style ids resolve
 * through workbook.styles and patches write inline objects.
 */

export type SheetUnderline = 'none' | 'single' | 'double' | 'singleAccounting' | 'doubleAccounting';

export type SheetBorderPreset =
  | 'none'
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'all'
  | 'outside'
  | 'thickBox'
  | 'doubleBottom'
  | 'insideHorizontal'
  | 'insideVertical'
  | 'inside';

export type SheetBorderStyle =
  | 'thin'
  | 'hair'
  | 'dotted'
  | 'dashed'
  | 'dashDot'
  | 'dashDotDot'
  | 'double'
  | 'medium'
  | 'mediumDashed'
  | 'mediumDashDot'
  | 'mediumDashDotDot'
  | 'slantDashDot'
  | 'thick';

export interface SheetFormatPatch {
  fontFamily?: string | null | undefined;
  fontSize?: number | null | undefined;
  fontSizeDelta?: number | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  underline?: SheetUnderline | undefined;
  strikethrough?: boolean | undefined;
  baseline?: 'normal' | 'superscript' | 'subscript' | undefined;
  fontColor?: string | null | undefined;
  fillColor?: string | null | undefined;
  border?:
    | {
        preset?: SheetBorderPreset | undefined;
        style?: SheetBorderStyle | undefined;
        color?: string | undefined;
        edges?:
          | PartialUndefined<
              Record<'top' | 'right' | 'bottom' | 'left' | 'diagonalDown' | 'diagonalUp', boolean>
            >
          | undefined;
      }
    | undefined;
  horizontal?:
    | 'left'
    | 'center'
    | 'right'
    | 'justify'
    | 'distributed'
    | 'fill'
    | 'centerContinuous'
    | null
    | undefined;
  vertical?: 'top' | 'middle' | 'bottom' | 'justify' | 'distributed' | null | undefined;
  wrap?: boolean | undefined;
  shrinkToFit?: boolean | undefined;
  indent?: number | undefined;
  indentDelta?: number | undefined;
  orientation?: number | 'vertical' | null | undefined;
  textDirection?: 'ltr' | 'rtl' | null | undefined;
  numberFormat?: string | null | undefined;
  decimalsDelta?: number | undefined;
  clearFormats?: boolean | undefined;
}

export const BORDER_STYLE_CODE: Record<SheetBorderStyle, number> = {
  thin: 1,
  hair: 2,
  dotted: 3,
  dashed: 4,
  dashDot: 5,
  dashDotDot: 6,
  double: 7,
  medium: 8,
  mediumDashed: 9,
  mediumDashDot: 10,
  mediumDashDotDot: 11,
  slantDashDot: 12,
  thick: 13,
};

export const UNDERLINE_CODE: Record<Exclude<SheetUnderline, 'none'>, number> = {
  single: 12,
  double: 10,
  singleAccounting: 18,
  doubleAccounting: 19,
};

export const HORIZONTAL_CODE: Record<string, number> = {
  left: 1,
  center: 2,
  right: 3,
  justify: 4,
  distributed: 6,
  // fill / centerContinuous have no Univer enum; stored as dockflow
  // extension keys below and round-trip through xlsx alignment names.
};

export const VERTICAL_CODE: Record<string, number> = { top: 1, middle: 2, bottom: 3 };

export const SHEET_FONTS = [
  'Calibri',
  'Arial',
  'Helvetica',
  'Times New Roman',
  'Georgia',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Courier New',
  'Consolas',
  'Segoe UI',
  'Cambria',
  'Garamond',
  'Comic Sans MS',
  'Impact',
  'Inter',
  'Roboto',
  'Open Sans',
];

export const SHEET_NUMBER_FORMATS: { id: string; label: string; pattern: string }[] = [
  { id: 'general', label: 'General', pattern: 'General' },
  { id: 'number', label: 'Number', pattern: '0.00' },
  { id: 'number0', label: 'Number (0 decimals)', pattern: '0' },
  { id: 'comma', label: 'Comma', pattern: '#,##0.00' },
  { id: 'currency', label: 'Currency', pattern: '"$"#,##0.00' },
  { id: 'currencyEur', label: 'Currency (EUR)', pattern: '#,##0.00 "€"' },
  {
    id: 'accounting',
    label: 'Accounting',
    pattern: '_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_);_(@_)',
  },
  {
    id: 'accountingEur',
    label: 'Accounting (EUR)',
    pattern: '_(* #,##0.00 "€"_);_(* (#,##0.00) "€"_);_(* "-"?? "€"_);_(@_)',
  },
  { id: 'shortDate', label: 'Short Date', pattern: 'yyyy-mm-dd' },
  { id: 'longDate', label: 'Long Date', pattern: 'dddd, mmmm d, yyyy' },
  { id: 'time', label: 'Time', pattern: 'h:mm:ss' },
  { id: 'timeAmPm', label: 'Time (AM/PM)', pattern: 'h:mm:ss AM/PM' },
  { id: 'elapsed', label: 'Elapsed Time', pattern: '[h]:mm:ss' },
  { id: 'percent', label: 'Percentage', pattern: '0.00%' },
  { id: 'percent0', label: 'Percentage (0 decimals)', pattern: '0%' },
  { id: 'fraction', label: 'Fraction', pattern: '# ?/?' },
  { id: 'fraction2', label: 'Fraction (2 digits)', pattern: '# ??/??' },
  { id: 'scientific', label: 'Scientific', pattern: '0.00E+00' },
  { id: 'text', label: 'Text', pattern: '@' },
  { id: 'negativeParens', label: 'Negative (parentheses)', pattern: '#,##0.00;(#,##0.00)' },
  { id: 'negativeRed', label: 'Negative (red)', pattern: '#,##0.00;[Red]-#,##0.00' },
  {
    id: 'negativeRedParens',
    label: 'Negative (red parentheses)',
    pattern: '#,##0.00;[Red](#,##0.00)',
  },
  { id: 'zip', label: 'ZIP Code', pattern: '00000' },
  { id: 'phone', label: 'Phone Number', pattern: '[<=9999999]###-####;(###) ###-####' },
];

export type BorderEdge = 't' | 'r' | 'b' | 'l' | 'tl_br' | 'bl_tr';

export { applyCellFormat } from '@dockflow/lib/sheet/apply-cell-format';
export { mergeCells } from '@dockflow/lib/sheet/merge-cells';
export { previewNumberFormat } from '@dockflow/lib/sheet/preview-number-format';
export { unmergeCells } from '@dockflow/lib/sheet/unmerge-cells';
