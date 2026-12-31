import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyCellFormat } from '../../../packages/client/src/lib/apply-cell-format';
import { formatCatalogue } from '../../../packages/client/src/lib/format-catalogue';
import { mergeCells } from '../../../packages/client/src/lib/merge-cells';
import { previewNumberFormat } from '../../../packages/client/src/lib/preview-number-format';
import { unmergeCells } from '../../../packages/client/src/lib/unmerge-cells';

function seeded(): SheetWorkbook {
  const workbook = blankWorkbook('Format');
  const sheet = workbook.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
  sheet.cellData = {
    '0': { '0': { v: 'Head', t: 1 }, '1': { v: 1234.567, t: 2 }, '2': { v: -42.5, t: 2 } },
    '1': { '0': { v: 'x', t: 1 }, '1': { v: 0.25, t: 2 }, '2': { v: 3, t: 2 } },
  };
  return workbook;
}

function styleOf(workbook: SheetWorkbook, row: number, column: number) {
  return workbook.sheets['sheet-1']?.cellData[String(row)]?.[String(column)]?.s as
    | Record<string, unknown>
    | undefined;
}

describe('sheet format engine', () => {
  test('font, colour, underline variants, baseline', () => {
    const { workbook, formatted } = applyCellFormat(seeded(), {
      range: 'A1:B1',
      format: {
        fontFamily: 'Georgia',
        fontSize: 14,
        bold: true,
        italic: true,
        underline: 'doubleAccounting',
        strikethrough: true,
        baseline: 'superscript',
        fontColor: '#f00',
        fillColor: '#00FF00',
      },
    });
    expect(formatted).toBe(2);
    const style = styleOf(workbook, 0, 0) as Record<string, unknown>;
    expect(style.ff).toBe('Georgia');
    expect(style.fs).toBe(14);
    expect(style.bl).toBe(1);
    expect(style.ul).toEqual({ s: 1, t: 19 });
    expect(style.va).toBe(3);
    expect(style.cl).toEqual({ rgb: '#ff0000' });
    expect(style.bg).toEqual({ rgb: '#00ff00' });
    const cleared = applyCellFormat(workbook, {
      range: 'A1',
      format: { fillColor: null, underline: 'none', fontSizeDelta: 2 },
    }).workbook;
    const after = styleOf(cleared, 0, 0) as Record<string, unknown>;
    expect(after.bg).toBeUndefined();
    expect(after.ul).toBeUndefined();
    expect(after.fs).toBe(16);
  });

  test('border presets, inside edges, diagonals, none', () => {
    const { workbook } = applyCellFormat(seeded(), {
      range: 'A1:C2',
      format: { border: { preset: 'outside', style: 'medium', color: '#123456' } },
    });
    const corner = styleOf(workbook, 0, 0)?.bd as Record<string, { s: number }>;
    expect(corner.t?.s).toBe(8);
    expect(corner.l?.s).toBe(8);
    expect(corner.b).toBeUndefined();
    const inside = applyCellFormat(workbook, {
      range: 'A1:C2',
      format: { border: { preset: 'inside' } },
    }).workbook;
    const centre = styleOf(inside, 0, 1)?.bd as Record<string, unknown>;
    expect(centre.b).toBeDefined();
    expect(centre.r).toBeDefined();
    const diag = applyCellFormat(inside, {
      range: 'A1',
      format: { border: { edges: { diagonalDown: true, diagonalUp: true } } },
    }).workbook;
    const bd = styleOf(diag, 0, 0)?.bd as Record<string, unknown>;
    expect(bd.tl_br).toBeDefined();
    expect(bd.bl_tr).toBeDefined();
    const none = applyCellFormat(diag, {
      range: 'A1:C2',
      format: { border: { preset: 'none' } },
    }).workbook;
    expect(styleOf(none, 0, 0)?.bd).toBeUndefined();
  });

  test('alignment, wrap, shrink, indent, orientation, direction', () => {
    const { workbook } = applyCellFormat(seeded(), {
      range: 'A1',
      format: {
        horizontal: 'centerContinuous',
        vertical: 'distributed',
        wrap: true,
        shrinkToFit: true,
        indentDelta: 2,
        orientation: 45,
        textDirection: 'rtl',
      },
    });
    const style = styleOf(workbook, 0, 0) as Record<string, unknown>;
    expect(style.dockflowHorizontal).toBe('centerContinuous');
    expect(style.dockflowVertical).toBe('distributed');
    expect(style.tb).toBe(3);
    expect(style.stf).toBe(1);
    expect(style.dockflowIndent).toBe(2);
    expect(style.tr).toEqual({ a: 45, v: 0 });
    expect(style.td).toBe(2);
    const vertical = applyCellFormat(workbook, {
      range: 'A1',
      format: { horizontal: 'justify', orientation: 'vertical', indentDelta: -5 },
    }).workbook;
    const after = styleOf(vertical, 0, 0) as Record<string, unknown>;
    expect(after.ht).toBe(4);
    expect(after.tr).toEqual({ a: 0, v: 1 });
    expect(after.dockflowIndent).toBeUndefined();
  });

  test('merge modes keep top-left, unmerge, overlap replaced', () => {
    const centred = mergeCells(seeded(), { range: 'A1:B1', mode: 'center' });
    expect(centred.merged).toBe(1);
    const sheet = centred.workbook.sheets['sheet-1'];
    expect(sheet?.mergeData).toHaveLength(1);
    expect(sheet?.cellData['0']?.['1']?.v).toBeUndefined();
    expect(styleOf(centred.workbook, 0, 0)?.ht).toBe(2);
    const across = mergeCells(seeded(), { range: 'A1:C2', mode: 'across' });
    expect(across.merged).toBe(2);
    const unmerged = unmergeCells(across.workbook, { range: 'B2' });
    expect(unmerged.unmerged).toBe(1);
    expect(() => mergeCells(seeded(), { range: 'A1' })).toThrow();
  });

  test('number formats, decimals, clear formats, style ids, whole column', () => {
    const { workbook } = applyCellFormat(seeded(), {
      range: 'B1',
      format: { numberFormat: 'accounting' },
    });
    expect(((styleOf(workbook, 0, 1)?.n ?? {}) as { pattern: string }).pattern).toContain('"$"');
    const more = applyCellFormat(workbook, { range: 'B1', format: { decimalsDelta: 1 } }).workbook;
    expect(((styleOf(more, 0, 1)?.n ?? {}) as { pattern: string }).pattern).toContain('0.000');
    const cleared = applyCellFormat(more, {
      range: 'B1',
      format: { clearFormats: true },
    }).workbook;
    expect(styleOf(cleared, 0, 1)).toBeUndefined();
    expect(cleared.sheets['sheet-1']?.cellData['0']?.['1']?.v).toBe(1234.567);

    const withId = seeded();
    withId.styles = { s1: { bl: 1, ff: 'Arial' } };
    const sheet = withId.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
    (sheet.cellData['0'] as Record<string, unknown>)['0'] = { v: 'Head', t: 1, s: 's1' };
    const patched = applyCellFormat(withId, { range: 'A1', format: { italic: true } }).workbook;
    expect(styleOf(patched, 0, 0)).toMatchObject({ bl: 1, ff: 'Arial', it: 1 });

    const column = applyCellFormat(seeded(), { range: 'B:B', format: { bold: true } });
    expect(column.formatted).toBe(2);
    expect(styleOf(column.workbook, 1, 1)?.bl).toBe(1);
  });

  test('preview matrix', () => {
    expect(previewNumberFormat(1234.567, 'comma')).toBe('1,234.57');
    expect(previewNumberFormat(0.25, 'percent')).toBe('25.00%');
    expect(previewNumberFormat(1234.5, 'currency')).toBe('$1,234.50');
    expect(previewNumberFormat(-42.5, 'accounting')).toBe('$ (42.50)');
    expect(previewNumberFormat(0, 'accounting')).toBe('$ -');
    expect(previewNumberFormat(-42.5, 'negativeRedParens')).toBe('(42.50)');
    expect(previewNumberFormat(45292, 'shortDate')).toBe('2024-01-01');
    expect(previewNumberFormat(45292, 'longDate')).toBe('Monday, January 1, 2024');
    expect(previewNumberFormat(0.5, 'time')).toBe('12:00:00');
    expect(previewNumberFormat(0.75, 'timeAmPm')).toBe('6:00:00 PM');
    expect(previewNumberFormat(1.5, 'elapsed')).toBe('36:00:00');
    expect(previewNumberFormat(1.5, 'fraction')).toBe('1 1/2');
    expect(previewNumberFormat(12345, 'scientific')).toBe('1.23E+4');
    expect(previewNumberFormat(42, 'zip')).toBe('00042');
    expect(previewNumberFormat('text', 'number')).toBe('text');
    expect(formatCatalogue().numberFormats.map((format) => format.id)).toEqual([
      'general',
      'number',
      'number0',
      'comma',
      'currency',
      'currencyEur',
      'accounting',
      'accountingEur',
      'shortDate',
      'longDate',
      'time',
      'timeAmPm',
      'elapsed',
      'percent',
      'percent0',
      'fraction',
      'fraction2',
      'scientific',
      'text',
      'negativeParens',
      'negativeRed',
      'negativeRedParens',
      'zip',
      'phone',
    ]);
  });
});
