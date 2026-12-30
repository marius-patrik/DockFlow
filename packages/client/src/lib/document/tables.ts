export type TableAlignment = 'left' | 'center' | 'right';

export type TableDirection = 'ltr' | 'rtl';

export type CellVerticalAlign = 'top' | 'center' | 'bottom';

export type CellTextDirection = 'horizontal' | 'rotate90' | 'rotate270';

export interface TableStyleOptions {
  headerRow: boolean;
  totalRow: boolean;
  bandedRows: boolean;
  bandedColumns: boolean;
  firstColumn: boolean;
  lastColumn: boolean;
}

export interface TableProperties {
  alignment: TableAlignment;
  indentCm: number;
  textWrapping: 'none' | 'around';
  cellMarginsCm: { top: number; bottom: number; left: number; right: number };
  cellSpacingCm: number;
  altTitle: string;
  altDescription: string;
  direction: TableDirection;
  styleId: string;
  styleOptions: TableStyleOptions;
  repeatHeaderRows: boolean;
  allowRowBreakAcrossPages: boolean;
}

export interface TableStyle {
  id: string;
  headerShading: string | null;
  bandedShading: string | null;
  totalShading: string | null;
  firstColumnShading: string | null;
  headerBold: boolean;
  totalBold: boolean;
  borderColour: string;
  borderWidthPt: number;
}

export const TABLE_STYLES: TableStyle[] = [
  {
    id: 'plain',
    headerShading: null,
    bandedShading: null,
    totalShading: null,
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: '#bfbfbf',
    borderWidthPt: 0.5,
  },
  {
    id: 'grid',
    headerShading: null,
    bandedShading: null,
    totalShading: null,
    firstColumnShading: null,
    headerBold: false,
    totalBold: false,
    borderColour: '#000000',
    borderWidthPt: 0.5,
  },
  {
    id: 'light-shading',
    headerShading: '#4472c4',
    bandedShading: '#d9e2f3',
    totalShading: '#b4c6e7',
    firstColumnShading: '#d9e2f3',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
  {
    id: 'light-grid-accent',
    headerShading: '#ddebf7',
    bandedShading: null,
    totalShading: '#ddebf7',
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: '#5b9bd5',
    borderWidthPt: 0.5,
  },
  {
    id: 'medium-shading',
    headerShading: '#2e75b6',
    bandedShading: '#bdd7ee',
    totalShading: '#9dc3e6',
    firstColumnShading: '#bdd7ee',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
  {
    id: 'medium-grid',
    headerShading: '#8496b0',
    bandedShading: '#d6dce4',
    totalShading: '#aeb9ca',
    firstColumnShading: '#d6dce4',
    headerBold: true,
    totalBold: true,
    borderColour: '#44546a',
    borderWidthPt: 0.75,
  },
  {
    id: 'dark-list',
    headerShading: '#262626',
    bandedShading: '#e7e6e6',
    totalShading: '#bfbfbf',
    firstColumnShading: '#e7e6e6',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
];

export const DEFAULT_PROPERTIES: TableProperties = {
  alignment: 'left',
  indentCm: 0,
  textWrapping: 'none',
  cellMarginsCm: { top: 0, bottom: 0, left: 0.19, right: 0.19 },
  cellSpacingCm: 0,
  altTitle: '',
  altDescription: '',
  direction: 'ltr',
  styleId: 'plain',
  styleOptions: {
    headerRow: true,
    totalRow: false,
    bandedRows: true,
    bandedColumns: false,
    firstColumn: false,
    lastColumn: false,
  },
  repeatHeaderRows: false,
  allowRowBreakAcrossPages: true,
};

export interface ResolvedCellStyle {
  shading: string | null;
  bold: boolean;
}

export interface TableCellModel {
  text: string;
  colspan: number;
  rowspan: number;
  shading: string | null;
  verticalAlign: CellVerticalAlign;
  textDirection: CellTextDirection;
}

export interface SortKey {
  column: number;
  direction: 'ascending' | 'descending';
  type: 'text' | 'number' | 'date';
}

export interface FormulaResult {
  value: number | null;
  formatted: string;
  error: string | null;
}

export const FORMULA_FUNCTIONS = [
  'SUM',
  'AVERAGE',
  'COUNT',
  'MAX',
  'MIN',
  'PRODUCT',
  'IF',
  'ROUND',
  'ABS',
  'INT',
  'MOD',
  'SIGN',
  'DEFINED',
  'AND',
  'OR',
  'NOT',
] as const;
