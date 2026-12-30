import { describe, expect, test } from 'bun:test';
import { autoFitColumnWidths } from '../../../packages/client/src/lib/document/auto-fit-column-widths';
import { columnLetters } from '../../../packages/client/src/lib/document/column-letters';
import { deleteCells } from '../../../packages/client/src/lib/document/delete-cells';
import { deleteColumns } from '../../../packages/client/src/lib/document/delete-columns';
import { deleteRows } from '../../../packages/client/src/lib/document/delete-rows';
import { distributeColumnWidths } from '../../../packages/client/src/lib/document/distribute-column-widths';
import { evaluateTableFormula } from '../../../packages/client/src/lib/document/evaluate-table-formula';
import { insertCells } from '../../../packages/client/src/lib/document/insert-cells';
import { insertColumns } from '../../../packages/client/src/lib/document/insert-columns';
import { insertRows } from '../../../packages/client/src/lib/document/insert-rows';
import { mergeCells } from '../../../packages/client/src/lib/document/merge-cells';
import { normalizeGrid } from '../../../packages/client/src/lib/document/normalize-grid';
import { normalizeTableProperties } from '../../../packages/client/src/lib/document/normalize-table-properties';
import { parseCellReference } from '../../../packages/client/src/lib/document/parse-cell-reference';
import { resolveTableStyle } from '../../../packages/client/src/lib/document/resolve-table-style';
import { sortTable } from '../../../packages/client/src/lib/document/sort-table';
import { splitCell } from '../../../packages/client/src/lib/document/split-cell';
import { splitTableAtRow } from '../../../packages/client/src/lib/document/split-table-at-row';
import { TABLE_STYLES } from '../../../packages/client/src/lib/document/tables';

const grid = () =>
  normalizeGrid([
    ['Name', 'Qty', 'Price'],
    ['Apples', '3', '10'],
    ['Pears', '5', '4'],
    ['Total', '8', '14'],
  ]);

describe('document tables properties + styles', () => {
  test('junk repairs to defaults, unknown style falls back', () => {
    const props = normalizeTableProperties({ styleId: 'nope', indentCm: 99 } as never);
    expect(props.styleId).toBe('plain');
    expect(props.indentCm).toBe(10);
    expect(props.cellMarginsCm.left).toBe(0.19);
    expect(normalizeTableProperties(null).styleOptions.headerRow).toBe(true);
  });

  test('style options drive shading and bold', () => {
    const props = normalizeTableProperties({
      styleId: 'light-shading',
      styleOptions: { headerRow: true, totalRow: true, bandedRows: true, firstColumn: true },
    } as never);
    const resolved = resolveTableStyle(props, 4, 3);
    expect(resolved[0]![0]!.shading).toBe('#4472c4');
    expect(resolved[0]![0]!.bold).toBe(true);
    expect(resolved[3]![1]!.shading).toBe('#b4c6e7');
    expect(resolved[2]![0]!.bold).toBe(true);
    const tableStylesIds = TABLE_STYLES.map((entry) => entry.id);
    expect(new Set(tableStylesIds).size).toBe(tableStylesIds.length);
    // Legacy ids stay first so stored documents keep resolving.
    expect(tableStylesIds.slice(0, 7)).toEqual([
      'plain',
      'grid',
      'light-shading',
      'light-grid-accent',
      'medium-shading',
      'medium-grid',
      'dark-list',
    ]);
  });

  test('built-in gallery covers Word families and every accent variant', () => {
    expect(TABLE_STYLES.length).toBe(84);
    const byId = new Map(TABLE_STYLES.map((style) => [style.id, style]));
    for (const id of [
      'plain-5',
      'grid-light',
      'light-shading-accent-6',
      'light-list',
      'light-list-accent-3',
      'light-grid',
      'light-grid-accent-6',
      'medium-shading-2',
      'medium-shading-1-accent-1',
      'medium-shading-2-accent-6',
      'medium-list-1',
      'medium-list-2-accent-4',
      'medium-grid-2',
      'medium-grid-3-accent-5',
      'dark-list-accent-2',
    ]) {
      expect(byId.get(id)?.name.length).toBeGreaterThan(0);
      expect(normalizeTableProperties({ styleId: id }).styleId).toBe(id);
    }
    // Accent variants are visually distinct in the header row.
    const headers = [1, 2, 3, 4, 5, 6].map(
      (n) => byId.get(`medium-shading-1-accent-${n}`)?.headerShading,
    );
    expect(new Set(headers).size).toBe(6);
    // Gallery groups partition the catalogue in Word family order.
    const gallery = tableStyleGallery();
    expect(gallery.map((group) => [group.family, group.styles.length])).toEqual([
      ['plain', 7],
      ['light', 21],
      ['medium', 49],
      ['dark', 7],
    ]);
    expect(gallery.flatMap((group) => group.styles.map((style) => style.id)).sort()).toEqual(
      TABLE_STYLES.map((style) => style.id).sort(),
    );
    // A dark accent style resolves header/total shading + bold end to end.
    const resolved = resolveTableStyle(
      normalizeTableProperties({
        styleId: 'dark-list-accent-2',
        styleOptions: { headerRow: true, totalRow: true, bandedRows: true },
      } as never),
      4,
      2,
    );
    expect(resolved[0]![0]!.shading).toBe(byId.get('dark-list-accent-2')?.headerShading);
    expect(resolved[0]![0]!.bold).toBe(true);
    expect(resolved[3]![0]!.shading).toBe(byId.get('dark-list-accent-2')?.totalShading);
  });
});

describe('document tables grid ops', () => {
  test('insert/delete rows and columns', () => {
    expect(insertRows(grid(), 1)).toHaveLength(5);
    expect(insertColumns(grid(), 0)[0]).toHaveLength(4);
    expect(deleteRows(grid(), 1)[1]![0]!.text).toBe('Pears');
    expect(deleteColumns(grid(), 1)[0]![1]!.text).toBe('Price');
    expect(deleteRows(grid(), 0, 99)).toHaveLength(1);
  });

  test('insert/delete cells shift', () => {
    const shifted = insertCells(grid(), 1, 1, 'right');
    expect(shifted[1]![2]!.text).toBe('3');
    const down = insertCells(grid(), 1, 1, 'down');
    expect(down[2]![1]!.text).toBe('3');
    expect(deleteCells(grid(), 1, 0, 'left')[1]![1]!.text).toBe('10');
    expect(deleteCells(grid(), 1, 0, 'up')[1]![0]!.text).toBe('Pears');
  });

  test('merge, split cell, split table', () => {
    const merged = mergeCells(grid(), 1, 0, 1, 1);
    expect(merged[1]![0]!.text).toBe('Apples 3');
    expect(merged[1]![0]!.colspan).toBe(2);
    expect(merged[1]![1]!.colspan).toBe(0);
    const split = splitCell(merged, 1, 0);
    expect(split[1]![0]!.colspan).toBe(1);
    expect(split[1]![1]!.text).toBe('');
    const [head, tail] = splitTableAtRow(grid(), 2);
    expect(head).toHaveLength(2);
    expect(tail[0]![0]!.text).toBe('Pears');
  });

  test('multi-key sort keeps header, widths distribute/autofit', () => {
    const sorted = sortTable(grid().slice(0, 3), [
      { column: 1, direction: 'descending', type: 'number' },
    ]);
    expect(sorted[0]![0]!.text).toBe('Name');
    expect(sorted[1]![0]!.text).toBe('Pears');
    expect(distributeColumnWidths(4)).toEqual([4, 4, 4, 4]);
    const fitted = autoFitColumnWidths(grid());
    expect(fitted).toHaveLength(3);
    expect(fitted[0]).toBeGreaterThan(fitted[1]!);
  });
});

describe('document table formulas', () => {
  const numbers = [
    ['Item', 'Qty', 'Price'],
    ['Apples', '3', '10'],
    ['Pears', '5', '4'],
    ['Total', '', ''],
  ];

  test('positional, range and function formulas', () => {
    expect(evaluateTableFormula('=SUM(ABOVE)', numbers, { row: 3, col: 1 }).value).toBe(8);
    expect(evaluateTableFormula('SUM(B2:B3)', numbers).value).toBe(8);
    expect(evaluateTableFormula('AVERAGE(C2:C3)', numbers).value).toBe(7);
    expect(evaluateTableFormula('PRODUCT(LEFT)', numbers, { row: 1, col: 2 }).value).toBe(3);
    expect(evaluateTableFormula('COUNT(ABOVE)', numbers, { row: 3, col: 2 }).value).toBe(2);
    expect(evaluateTableFormula('MAX(B2:C3)', numbers).value).toBe(10);
  });

  test('scalar functions, IF, bookmarks, formats, errors', () => {
    expect(evaluateTableFormula('IF(B2>2,ROUND(1.234,2),0)', numbers).value).toBe(1.23);
    expect(evaluateTableFormula('ABS(-3)+INT(2.9)+MOD(7,3)+SIGN(-2)', numbers).value).toBe(5);
    expect(evaluateTableFormula('AND(TRUE,NOT(FALSE))', numbers).value).toBe(1);
    expect(evaluateTableFormula('Rate*B2', numbers, { row: 0, col: 0 }, { RATE: 2 }).value).toBe(6);
    expect(
      evaluateTableFormula('SUM(ABOVE)', numbers, { row: 3, col: 1 }, {}, '#,##0.00').formatted,
    ).toBe('8.00');
    expect(evaluateTableFormula('Missing+1', numbers).error).toBe('!Undefined Bookmark');
    expect(evaluateTableFormula('SUM(', numbers).error).toBe('!Syntax Error');
  });

  test('cell references', () => {
    expect(columnLetters(27)).toBe('AB');
    expect(parseCellReference('B3')).toEqual({ row: 2, col: 1 });
    expect(parseCellReference('nope')).toBeNull();
  });
});
