import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { BUILTIN_TABLE_STYLES } from '@dockflow/plugin-sheet/functions/sheet-styles';
import { applyCellFormat } from '../../../packages/client/src/lib/apply-cell-format';
import { applyTableStyle } from '../../../packages/client/src/lib/apply-table-style';
import { deleteTableStyle } from '../../../packages/client/src/lib/delete-table-style';
import { patchFromStyleObject } from '../../../packages/client/src/lib/patch-from-style-object';
import { applyCellStyle } from '../../../packages/client/src/lib/sheet-styles-apply-cell-style';
import { cellStyleCatalogue } from '../../../packages/client/src/lib/sheet-styles-cell-style-catalogue';
import { deleteCellStyle } from '../../../packages/client/src/lib/sheet-styles-delete-cell-style';
import { duplicateCellStyle } from '../../../packages/client/src/lib/sheet-styles-duplicate-cell-style';
import { mergeCellStyles } from '../../../packages/client/src/lib/sheet-styles-merge-cell-styles';
import { upsertCellStyle } from '../../../packages/client/src/lib/sheet-styles-upsert-cell-style';
import { tableStyleCatalogue } from '../../../packages/client/src/lib/table-style-catalogue';
import { tint } from '../../../packages/client/src/lib/tint';
import { upsertTableStyle } from '../../../packages/client/src/lib/upsert-table-style';

function seeded(): SheetWorkbook {
  const workbook = blankWorkbook('Styles');
  const sheet = workbook.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
  sheet.cellData = {
    '0': { '0': { v: 'Item', t: 1 }, '1': { v: 'Qty', t: 1 } },
    '1': { '0': { v: 'a', t: 1 }, '1': { v: 2, t: 2 } },
    '2': { '0': { v: 'b', t: 1 }, '1': { v: 3, t: 2 } },
    '3': { '0': { v: 'Total', t: 1 }, '1': { v: 5, t: 2 } },
  };
  return workbook;
}

function styleOf(workbook: SheetWorkbook, row: number, column: number) {
  return workbook.sheets['sheet-1']?.cellData[String(row)]?.[String(column)]?.s as
    | Record<string, unknown>
    | undefined;
}

describe('sheet cell styles', () => {
  test('catalogue has the Excel built-in set grouped by category', () => {
    const { styles } = cellStyleCatalogue();
    const names = styles.map((s) => s.name);
    for (const name of [
      'Normal',
      'Good',
      'Bad',
      'Neutral',
      'Input',
      'Output',
      'Calculation',
      'Check Cell',
      'Linked Cell',
      'Heading 1',
      'Title',
      'Total',
      'Accent1',
      'Accent6 60%',
      'Currency',
      'Comma [0]',
      'Percent',
      'Hyperlink',
    ]) {
      expect(names).toContain(name);
    }
    expect(styles.every((s) => s.builtin)).toBe(true);
    expect([...new Set(styles.map((s) => s.category))].sort()).toEqual([
      'Data and Model',
      'Good, Bad and Neutral',
      'Number Format',
      'Themed Cell Styles',
      'Titles and Headings',
    ]);
  });

  test('apply built-in, custom, and Normal clears', () => {
    const good = applyCellStyle(seeded(), { range: 'A2:B2', styleName: 'Good' });
    expect(good.formatted).toBe(2);
    expect(styleOf(good.workbook, 1, 0)?.bg).toEqual({ rgb: '#c6efce' });
    expect(styleOf(good.workbook, 1, 0)?.cl).toEqual({ rgb: '#006100' });

    const withCustom = upsertCellStyle(good.workbook, {
      name: 'Mine',
      patch: { bold: true, fillColor: '#123456', numberFormat: 'percent' },
      protection: { locked: true },
    }).workbook;
    const applied = applyCellStyle(withCustom, { range: 'B2', styleName: 'mine' });
    expect(styleOf(applied.workbook, 1, 1)?.bl).toBe(1);
    expect(styleOf(applied.workbook, 1, 1)?.n).toEqual({ pattern: '0.00%' });

    const normal = applyCellStyle(applied.workbook, { range: 'A2:B2', styleName: 'Normal' });
    expect(styleOf(normal.workbook, 1, 0)).toBeUndefined();
    expect(() => applyCellStyle(seeded(), { range: 'A1', styleName: 'Nope' })).toThrow();
  });

  test('modify built-in stores override; delete restores it', () => {
    const modified = upsertCellStyle(seeded(), {
      name: 'Good',
      patch: { fillColor: '#000000', fontColor: '#ffffff' },
    }).workbook;
    const entry = cellStyleCatalogue(modified).styles.find((s) => s.name === 'Good');
    expect(entry?.overridden).toBe(true);
    const applied = applyCellStyle(modified, { range: 'A2', styleName: 'Good' });
    expect(styleOf(applied.workbook, 1, 0)?.bg).toEqual({ rgb: '#000000' });

    const deleted = deleteCellStyle(modified, { styleName: 'Good' });
    expect(deleted.restoredBuiltin).toBe(true);
    const restored = applyCellStyle(deleted.workbook, { range: 'A2', styleName: 'Good' });
    expect(styleOf(restored.workbook, 1, 0)?.bg).toEqual({ rgb: '#c6efce' });
    expect(() => deleteCellStyle(seeded(), { styleName: 'Good' })).toThrow(/Built-in/);
    expect(() => deleteCellStyle(seeded(), { styleName: 'Ghost' })).toThrow(/not found/);
  });

  test('duplicate names uniquely; explicit clash refused', () => {
    const once = duplicateCellStyle(seeded(), { styleName: 'Heading 1' });
    expect(once.style.name).toBe('Heading 1 Copy');
    const twice = duplicateCellStyle(once.workbook, { styleName: 'Heading 1' });
    expect(twice.style.name).toBe('Heading 1 Copy 2');
    expect(() => duplicateCellStyle(twice.workbook, { styleName: 'Good', newName: 'Bad' })).toThrow(
      /already exists/,
    );
    const named = duplicateCellStyle(seeded(), { styleName: 'Good', newName: 'Great' });
    expect(cellStyleCatalogue(named.workbook).styles.some((s) => s.name === 'Great')).toBe(true);
  });

  test('new style from selection captures resolved formatting', () => {
    const formatted = applyCellFormat(seeded(), {
      range: 'A1',
      format: {
        fontFamily: 'Georgia',
        fontSize: 14,
        bold: true,
        fillColor: '#ffee00',
        horizontal: 'center',
        wrap: true,
        numberFormat: 'currency',
        border: { preset: 'all', style: 'medium', color: '#ff0000' },
      },
    }).workbook;
    const created = upsertCellStyle(formatted, { name: 'From A1', fromRange: 'A1:B2' });
    const patch = created.style.patch as Record<string, unknown>;
    expect(patch.fontFamily).toBe('Georgia');
    expect(patch.fontSize).toBe(14);
    expect(patch.bold).toBe(true);
    expect(patch.fillColor).toBe('#ffee00');
    expect(patch.horizontal).toBe('center');
    expect(patch.wrap).toBe(true);
    expect(patch.numberFormat).toBe('"$"#,##0.00');
    const border = patch.border as { style: string; edges: Record<string, boolean> };
    expect(border.style).toBe('medium');
    expect(border.edges.top).toBe(true);
    const applied = applyCellStyle(created.workbook, { range: 'B3', styleName: 'From A1' });
    expect(styleOf(applied.workbook, 2, 1)?.ff).toBe('Georgia');
  });

  test('patchFromStyleObject decodes underline/baseline/indent/orientation', () => {
    const patch = patchFromStyleObject({
      ul: { s: 1, t: 10 },
      va: 3,
      dockflowIndent: 2,
      tr: { a: 45, v: 0 },
      td: 2,
      st: { s: 1 },
    });
    expect(patch.underline).toBe('double');
    expect(patch.baseline).toBe('superscript');
    expect(patch.indent).toBe(2);
    expect(patch.orientation).toBe(45);
    expect(patch.textDirection).toBe('rtl');
    expect(patch.strikethrough).toBe(true);
  });

  test('merge styles from another workbook: skip vs overwrite', () => {
    const source = upsertCellStyle(
      upsertCellStyle(seeded(), { name: 'Mine', patch: { bold: true } }).workbook,
      { name: 'Theirs', patch: { italic: true } },
    ).workbook;
    const target = upsertCellStyle(seeded(), {
      name: 'Mine',
      patch: { fillColor: '#111111' },
    }).workbook;
    const skipped = mergeCellStyles(target, { source });
    expect(skipped.added).toEqual(['Theirs']);
    expect(skipped.skipped).toEqual(['Mine']);
    expect(skipped.overwritten).toEqual([]);
    const overwritten = mergeCellStyles(target, { source, overwrite: true });
    expect(overwritten.overwritten).toEqual(['Mine']);
    const mine = cellStyleCatalogue(overwritten.workbook).styles.find((s) => s.name === 'Mine');
    expect(mine?.patch.bold).toBe(true);
  });
});

describe('sheet table styles', () => {
  test('gallery counts: Light 21, Medium 28, Dark 11', () => {
    expect(BUILTIN_TABLE_STYLES.filter((s) => s.kind === 'light')).toHaveLength(21);
    expect(BUILTIN_TABLE_STYLES.filter((s) => s.kind === 'medium')).toHaveLength(28);
    expect(BUILTIN_TABLE_STYLES.filter((s) => s.kind === 'dark')).toHaveLength(11);
    expect(tint('#000000', 1)).toBe('#ffffff');
    expect(tint('#4472c4', 0)).toBe('#4472c4');
  });

  test('apply medium style: header, banding, total, first column, filters', () => {
    const result = applyTableStyle(seeded(), {
      range: 'A1:B4',
      styleId: 'medium-2',
      options: { totalRow: true, firstColumn: true, filterButtons: true },
    });
    expect(result.formatted).toBe(8);
    const header = styleOf(result.workbook, 0, 0);
    expect(header?.bg).toEqual({ rgb: '#4472c4' });
    expect(header?.cl).toEqual({ rgb: '#ffffff' });
    expect(header?.bl).toBe(1);
    // First data row unbanded, second banded.
    expect(styleOf(result.workbook, 1, 1)?.bg).toEqual({ rgb: '#ffffff' });
    expect(styleOf(result.workbook, 2, 1)?.bg).toEqual({ rgb: tint('#4472c4', 0.8) });
    // First column bold, total row bold with total fill.
    expect(styleOf(result.workbook, 1, 0)?.bl).toBe(1);
    expect(styleOf(result.workbook, 3, 1)?.bl).toBe(1);
    expect(styleOf(result.workbook, 3, 1)?.bg).toEqual({ rgb: tint('#4472c4', 0.6) });
    const sheet = result.workbook.sheets['sheet-1'];
    expect(sheet?.autoFilter?.range).toEqual({
      startRow: 0,
      startColumn: 0,
      endRow: 3,
      endColumn: 1,
    });
  });

  test('light style header underline; options off; unknown refused', () => {
    const result = applyTableStyle(seeded(), {
      range: 'A1:B3',
      styleId: 'Table Style Light 2',
      options: { bandedRows: false, bandedColumns: true },
    });
    const header = styleOf(result.workbook, 0, 0) as { bd?: Record<string, unknown> };
    expect(header.bd?.b).toBeDefined();
    expect(styleOf(result.workbook, 1, 0)?.bg).toEqual({ rgb: '#ffffff' });
    expect(styleOf(result.workbook, 1, 1)?.bg).not.toEqual({ rgb: '#ffffff' });
    expect(() => applyTableStyle(seeded(), { range: 'A1:B2', styleId: 'medium-99' })).toThrow();
  });

  test('custom table style lifecycle', () => {
    const created = upsertTableStyle(seeded(), {
      name: 'Brand',
      headerFill: '#123456',
      headerColor: '#ffffff',
      bandFill: '#ddeeff',
    });
    expect(tableStyleCatalogue(created.workbook).styles.some((s) => s.id === 'custom:Brand')).toBe(
      true,
    );
    const applied = applyTableStyle(created.workbook, { range: 'A1:B3', styleId: 'custom:Brand' });
    expect(styleOf(applied.workbook, 0, 0)?.bg).toEqual({ rgb: '#123456' });
    const modified = upsertTableStyle(created.workbook, {
      name: 'Brand',
      headerFill: '#654321',
      headerColor: '#ffffff',
      bandFill: '#ddeeff',
    });
    expect(modified.workbook.tableStyles).toHaveLength(1);
    expect(modified.workbook.tableStyles[0]?.headerFill).toBe('#654321');
    const deleted = deleteTableStyle(modified.workbook, { name: 'Brand' });
    expect(deleted.workbook.tableStyles).toHaveLength(0);
    expect(() => deleteTableStyle(seeded(), { name: 'Table Style Light 1' })).toThrow(/Built-in/);
    expect(() =>
      upsertTableStyle(seeded(), {
        name: 'Table Style Dark 1',
        headerFill: '#000000',
        headerColor: '#ffffff',
        bandFill: '#eeeeee',
      }),
    ).toThrow(/Built-in/);
  });
});
