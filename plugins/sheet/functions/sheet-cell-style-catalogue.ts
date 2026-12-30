import type { SheetCellStyle } from './sheet-model';
import { SHEET_STYLE_FONT_SIZE } from './sheet-styles';

/**
 * Built-in Excel cell-style catalogue (.agents/notes/requirements/sheet-cell-styles.md).
 * Data only: definitions materialise into `workbook.cellStyles` on
 * first use so modify/duplicate/delete work uniformly.
 */

function mixWithWhite(hex: string, whiteShare: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const base = (value >> shift) & 0xff;
    return Math.round(base + (255 - base) * whiteShare)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

const ACCENTS: [string, string][] = [
  ['Accent1', '#4472c4'],
  ['Accent2', '#ed7d31'],
  ['Accent3', '#a5a5a5'],
  ['Accent4', '#ffc000'],
  ['Accent5', '#5b9bd5'],
  ['Accent6', '#70ad47'],
];

function accentStyles(): SheetCellStyle[] {
  const styles: SheetCellStyle[] = [];
  for (const [name, color] of ACCENTS) {
    styles.push({
      name,
      builtIn: true,
      category: 'themed',
      format: { bold: true, fontColor: '#ffffff', fillColor: color },
    });
    for (const percent of [20, 40, 60] as const) {
      styles.push({
        name: `${percent}% - ${name}`,
        builtIn: true,
        category: 'themed',
        format: {
          fontColor: percent === 60 ? '#ffffff' : color,
          fillColor: mixWithWhite(color, 1 - percent / 100),
        },
      });
    }
  }
  return styles;
}

export const SHEET_BUILT_IN_CELL_STYLES: SheetCellStyle[] = [
  { name: 'Normal', builtIn: true, category: 'goodBadNeutral', format: {} },
  {
    name: 'Good',
    builtIn: true,
    category: 'goodBadNeutral',
    format: { fontColor: '#006100', fillColor: '#c6efce' },
  },
  {
    name: 'Bad',
    builtIn: true,
    category: 'goodBadNeutral',
    format: { fontColor: '#9c0006', fillColor: '#ffc7ce' },
  },
  {
    name: 'Neutral',
    builtIn: true,
    category: 'goodBadNeutral',
    format: { fontColor: '#9c5700', fillColor: '#ffeb9c' },
  },
  {
    name: 'Input',
    builtIn: true,
    category: 'dataModel',
    format: {
      fontColor: '#3f3f76',
      fillColor: '#ffcc99',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    },
  },
  {
    name: 'Calculation',
    builtIn: true,
    category: 'dataModel',
    format: {
      bold: true,
      fontColor: '#fa7d00',
      fillColor: '#f2f2f2',
      border: { preset: 'all', style: 'thin', color: '#7f7f7f' },
    },
  },
  {
    name: 'Check Cell',
    builtIn: true,
    category: 'dataModel',
    format: {
      bold: true,
      fontColor: '#ffffff',
      fillColor: '#a5a5a5',
      border: { preset: 'all', style: 'double', color: '#3f3f3f' },
    },
  },
  {
    name: 'Linked Cell',
    builtIn: true,
    category: 'dataModel',
    format: {
      fontColor: '#fa7d00',
      fillColor: '#f2f2f2',
      border: { preset: 'bottom', style: 'double', color: '#ff8001' },
    },
  },
  {
    name: 'Heading 1',
    builtIn: true,
    category: 'titlesHeadings',
    format: {
      bold: true,
      fontSize: SHEET_STYLE_FONT_SIZE.heading1,
      fontColor: '#44546a',
      border: { preset: 'bottom', style: 'medium', color: '#4472c4' },
    },
  },
  {
    name: 'Heading 2',
    builtIn: true,
    category: 'titlesHeadings',
    format: {
      bold: true,
      fontSize: SHEET_STYLE_FONT_SIZE.heading2,
      fontColor: '#44546a',
      border: { preset: 'bottom', style: 'thin', color: '#a5a5a5' },
    },
  },
  {
    name: 'Heading 3',
    builtIn: true,
    category: 'titlesHeadings',
    format: { bold: true, fontColor: '#44546a' },
  },
  {
    name: 'Heading 4',
    builtIn: true,
    category: 'titlesHeadings',
    format: { bold: true, italic: true, fontColor: '#44546a' },
  },
  {
    name: 'Title',
    builtIn: true,
    category: 'titlesHeadings',
    format: { fontSize: SHEET_STYLE_FONT_SIZE.title, fontColor: '#44546a' },
  },
  {
    name: 'Total',
    builtIn: true,
    category: 'titlesHeadings',
    format: {
      bold: true,
      border: { preset: 'doubleBottom', style: 'thin', color: '#44546a' },
    },
  },
  ...accentStyles(),
  {
    name: 'Comma',
    builtIn: true,
    category: 'numberFormat',
    format: { numberFormat: '#,##0.00' },
  },
  {
    name: 'Comma [0]',
    builtIn: true,
    category: 'numberFormat',
    format: { numberFormat: '#,##0' },
  },
  {
    name: 'Currency',
    builtIn: true,
    category: 'numberFormat',
    format: { numberFormat: '"$"#,##0.00' },
  },
  {
    name: 'Currency [0]',
    builtIn: true,
    category: 'numberFormat',
    format: { numberFormat: '"$"#,##0' },
  },
  {
    name: 'Percent',
    builtIn: true,
    category: 'numberFormat',
    format: { numberFormat: '0%' },
  },
  {
    name: 'Warning Text',
    builtIn: true,
    category: 'dataModel',
    format: { fontColor: '#ff0000' },
  },
  {
    name: 'Note',
    builtIn: true,
    category: 'dataModel',
    format: {
      fillColor: '#ffffcc',
      border: { preset: 'all', style: 'thin', color: '#bfbfbf' },
    },
  },
  {
    name: 'Explanatory Text',
    builtIn: true,
    category: 'dataModel',
    format: { italic: true, fontColor: '#7f7f7f' },
  },
  {
    name: 'Hyperlink',
    builtIn: true,
    category: 'dataModel',
    format: { fontColor: '#0563c1', underline: 'single' },
  },
  {
    name: 'Followed Hyperlink',
    builtIn: true,
    category: 'dataModel',
    format: { fontColor: '#954f72', underline: 'single' },
  },
];
