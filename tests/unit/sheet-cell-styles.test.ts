import { describe, expect, test } from 'bun:test';
import {
  applyCellStyle,
  cellStyleCatalogue,
  cellStyleFromSelection,
  deleteCellStyle,
  mergeCellStyles,
  upsertCellStyle,
} from '../../src/lib/sheet-cell-styles';
import { applyCellFormat } from '../../src/lib/sheet-format';
import { blankWorkbook, type SheetWorkbook, sheetWorkbookSchema } from '../../src/lib/sheet-model';

function seeded(): SheetWorkbook {
  const workbook = blankWorkbook('Styles');
  const sheet = workbook.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
  sheet.cellData = {
    '0': { '0': { v: 'Head', t: 1 }, '1': { v: 5, t: 2 } },
    '1': { '0': { v: 'x', t: 1 }, '1': { v: 7, t: 2 } },
  };
  return workbook;
}

function styleOf(workbook: SheetWorkbook, row: number, column: number) {
  return workbook.sheets['sheet-1']?.cellData[String(row)]?.[String(column)]?.s as
    | Record<string, unknown>
    | undefined;
}

describe('sheet cell styles engine', () => {
  test('catalogue has the Excel built-ins', () => {
    const names = cellStyleCatalogue().styles.map((style) => style.name);
    for (const expected of [
      'Normal',
      'Good',
      'Bad',
      'Neutral',
      'Input',
      'Calculation',
      'Check Cell',
      'Linked Cell',
      'Heading 1',
      'Heading 4',
      'Title',
      'Total',
      'Accent1',
      '20% - Accent6',
      'Comma',
      'Currency',
      'Percent',
    ]) {
      expect(names).toContain(expected);
    }
  });

  test('old snapshots parse with style defaults', () => {
    const parsed = sheetWorkbookSchema.parse({
      id: 'wb-1',
      name: 'Old',
      sheetOrder: ['sheet-1'],
      sheets: { 'sheet-1': { id: 'sheet-1', name: 'Sheet1' } },
    });
    expect(parsed.cellStyles).toEqual([]);
    expect(parsed.cellStyleAssignments).toEqual({});
    expect(parsed.deletedBuiltInCellStyles).toEqual([]);
  });

  test('apply materialises format and records assignment', () => {
    const { workbook, applied } = applyCellStyle(seeded(), {
      range: 'A1:B1',
      styleName: 'Good',
    });
    expect(applied).toBe(2);
    expect(styleOf(workbook, 0, 0)?.bg).toEqual({ rgb: '#c6efce' });
    expect(styleOf(workbook, 0, 1)?.cl).toEqual({ rgb: '#006100' });
    expect(workbook.cellStyleAssignments['sheet-1']).toEqual({ '0,0': 'Good', '0,1': 'Good' });
    expect(workbook.cellStyles.map((style) => style.name)).toContain('Good');
    // Per-cell border semantics: Total gives every cell a double bottom.
    const total = applyCellStyle(seeded(), { range: 'A1:B2', styleName: 'Total' }).workbook;
    const border = styleOf(total, 0, 0)?.bd as Record<string, { s: number }> | undefined;
    expect(border?.b?.s).toBe(7);
    // Empty cells in a finite range are styled too.
    const empty = applyCellStyle(blankWorkbook('Empty'), {
      range: 'B2:C3',
      styleName: 'Bad',
    });
    expect(empty.applied).toBe(4);
    expect(styleOf(empty.workbook, 2, 2)?.bg).toEqual({ rgb: '#ffc7ce' });
  });

  test('apply Normal clears assignment', () => {
    const styled = applyCellStyle(seeded(), { range: 'A1', styleName: 'Good' }).workbook;
    const cleared = applyCellStyle(styled, { range: 'A1', styleName: 'Normal' }).workbook;
    expect(cleared.cellStyleAssignments['sheet-1']).toBeUndefined();
  });

  test('modify re-applies to assigned cells only', () => {
    const styled = applyCellStyle(seeded(), { range: 'A1', styleName: 'Good' }).workbook;
    const { workbook, reapplied } = upsertCellStyle(styled, {
      name: 'Good',
      format: { bold: true, fillColor: '#0000ff', fontColor: '#ffffff' },
    });
    expect(reapplied).toBe(1);
    expect(styleOf(workbook, 0, 0)?.bg).toEqual({ rgb: '#0000ff' });
    expect(styleOf(workbook, 0, 0)?.bl).toBe(1);
    expect(styleOf(workbook, 0, 1)).toBeUndefined();
  });

  test('duplicate uniquifies by name and rejects collisions', () => {
    const { workbook, style } = upsertCellStyle(seeded(), {
      name: 'My Good',
      sourceName: 'Good',
    });
    expect(style.format.fillColor).toBe('#c6efce');
    expect(style.builtIn).toBeUndefined();
    expect(() => upsertCellStyle(workbook, { name: 'my good', sourceName: 'Bad' })).toThrow(
      'already exists',
    );
    expect(() => upsertCellStyle(seeded(), { name: 'X', sourceName: 'Nope' })).toThrow('not found');
  });

  test('delete keeps direct formatting, drops assignment, tombstones built-in', () => {
    const styled = applyCellStyle(seeded(), { range: 'A1:B1', styleName: 'Good' }).workbook;
    const { workbook, unassigned } = deleteCellStyle(styled, { name: 'Good' });
    expect(unassigned).toBe(2);
    expect(workbook.cellStyleAssignments).toEqual({});
    expect(styleOf(workbook, 0, 0)?.bg).toEqual({ rgb: '#c6efce' });
    expect(cellStyleCatalogue(workbook).styles.map((s) => s.name)).not.toContain('Good');
    expect(() => deleteCellStyle(workbook, { name: 'Normal' })).toThrow('cannot be deleted');
    expect(() => deleteCellStyle(workbook, { name: 'Good' })).toThrow('not found');
  });

  test('new style from selection captures format and protection', () => {
    const formatted = applyCellFormat(seeded(), {
      range: 'A1',
      format: {
        fontFamily: 'Georgia',
        fontSize: 14,
        bold: true,
        underline: 'double',
        fontColor: '#ff0000',
        fillColor: '#ffff00',
        border: { preset: 'all', style: 'medium', color: '#0000ff' },
        horizontal: 'center',
        vertical: 'middle',
        wrap: true,
        numberFormat: '0.00%',
      },
    }).workbook;
    const { workbook, style } = cellStyleFromSelection(formatted, {
      range: 'A1:B2',
      name: 'Captured',
      protection: { locked: false, hidden: true },
    });
    expect(style.format).toMatchObject({
      fontFamily: 'Georgia',
      fontSize: 14,
      bold: true,
      underline: 'double',
      fontColor: '#ff0000',
      fillColor: '#ffff00',
      horizontal: 'center',
      vertical: 'middle',
      wrap: true,
      numberFormat: '0.00%',
    });
    expect(style.format.border?.edges).toEqual({
      top: true,
      right: true,
      bottom: true,
      left: true,
    });
    expect(style.protection).toEqual({ locked: false, hidden: true });
    expect(workbook.cellStyles.map((s) => s.name)).toContain('Captured');
    // Round-trip: applying the captured style reproduces the look.
    const applied = applyCellStyle(workbook, { range: 'B2', styleName: 'Captured' }).workbook;
    expect(styleOf(applied, 1, 1)?.bg).toEqual({ rgb: '#ffff00' });
    expect(styleOf(applied, 1, 1)?.n).toEqual({ pattern: '0.00%' });
  });

  test('merge styles with skip, overwrite and rename conflicts', () => {
    const source = upsertCellStyle(seeded(), {
      name: 'Brand',
      format: { bold: true, fillColor: '#123456' },
    }).workbook;
    const sourceStyled = applyCellStyle(source, { range: 'A1', styleName: 'Good' }).workbook;

    const added = mergeCellStyles(seeded(), { source: sourceStyled });
    expect(added.outcomes).toContainEqual({ name: 'Brand', action: 'added' });
    // Good conflicts with the built-in catalogue entry: default skip.
    expect(added.outcomes).toContainEqual({ name: 'Good', action: 'skipped' });

    const target = applyCellStyle(added.workbook, { range: 'A1', styleName: 'Brand' }).workbook;
    const changedSource = upsertCellStyle(source, {
      name: 'Brand',
      format: { italic: true, fillColor: '#654321' },
    }).workbook;
    const overwritten = mergeCellStyles(target, {
      source: changedSource,
      onConflict: 'overwrite',
    });
    expect(overwritten.outcomes).toContainEqual({ name: 'Brand', action: 'overwritten' });
    expect(styleOf(overwritten.workbook, 0, 0)?.bg).toEqual({ rgb: '#654321' });

    const renamed = mergeCellStyles(target, { source: changedSource, onConflict: 'rename' });
    expect(renamed.outcomes).toContainEqual({
      name: 'Brand',
      action: 'renamed',
      finalName: 'Brand 2',
    });
    expect(renamed.workbook.cellStyles.map((s) => s.name)).toContain('Brand 2');
  });

  test('invalid names and ranges are rejected', () => {
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: '  ' })).toThrow('Invalid');
    expect(() => applyCellStyle(seeded(), { range: 'nope', styleName: 'Good' })).toThrow(
      'Invalid range',
    );
    expect(() => upsertCellStyle(seeded(), { name: '' })).toThrow('Invalid');
    expect(() => cellStyleFromSelection(seeded(), { range: 'A1', name: 'Good' })).toThrow(
      'already exists',
    );
  });
});
