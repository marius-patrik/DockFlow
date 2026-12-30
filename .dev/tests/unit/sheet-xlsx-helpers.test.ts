import { describe, expect, test } from 'bun:test';
import { workbookToXlsx, xlsxToWorkbook } from '../../../packages/server/src/sheet-xlsx';
import { argbToHex } from '../../../packages/server/src/sheet-xlsx/argb-to-hex';
import { cellRangeRef } from '../../../packages/server/src/sheet-xlsx/cell-range-ref';
import { parseCellRange } from '../../../packages/server/src/sheet-xlsx/parse-cell-range';
import { blankWorkbook } from '../../../plugins/sheet/functions/sheet-model';

describe('sheet-xlsx helpers', () => {
  test('parseCellRange handles absolute, lowercase and single-cell refs', () => {
    expect(parseCellRange('$B$2:AA10')).toEqual({
      startRow: 1,
      startColumn: 1,
      endRow: 9,
      endColumn: 26,
    });
    expect(parseCellRange('c3')).toEqual({
      startRow: 2,
      startColumn: 2,
      endRow: 2,
      endColumn: 2,
    });
  });

  test('cellRangeRef is the inverse of parseCellRange', () => {
    const range = { startRow: 0, startColumn: 0, endRow: 9, endColumn: 26 };
    expect(cellRangeRef(range)).toBe('A1:AA10');
    expect(parseCellRange(cellRangeRef(range))).toEqual(range);
  });

  test('argbToHex drops the alpha channel and tolerates missing colours', () => {
    expect(argbToHex({ argb: 'FF3366CC' })).toBe('#3366CC');
    expect(argbToHex({})).toBeUndefined();
    expect(argbToHex(undefined)).toBeUndefined();
  });

  test('workbook round-trips values, formula, merge and style through the barrel', async () => {
    const workbook = blankWorkbook('Helpers');
    const sheet = workbook.sheets[workbook.sheetOrder[0]!]!;
    sheet.cellData = {
      '0': {
        '0': { v: 10, t: 2 },
        '1': { v: 32, t: 2 },
        '2': { f: '=SUM(A1:B1)' },
        '3': { v: 'label', t: 1, s: { bl: 1, bg: { rgb: '#3366CC' } } },
      },
    };
    sheet.mergeData = [{ startRow: 1, startColumn: 0, endRow: 1, endColumn: 1 }];
    const bytes = await workbookToXlsx(workbook);
    expect(bytes.subarray(0, 2).toString()).toBe('PK');
    const roundTrip = await xlsxToWorkbook(bytes, 'Helpers');
    const rtSheet = roundTrip.sheets[roundTrip.sheetOrder[0]!]!;
    expect(rtSheet.cellData['0']?.['0']?.v).toBe(10);
    expect(rtSheet.cellData['0']?.['2']?.f).toBe('=SUM(A1:B1)');
    expect(rtSheet.cellData['0']?.['2']?.v).toBe(42);
    expect(rtSheet.cellData['0']?.['3']?.s).toMatchObject({ bl: 1, bg: { rgb: '#3366CC' } });
    expect(rtSheet.mergeData).toEqual([{ startRow: 1, startColumn: 0, endRow: 1, endColumn: 1 }]);
  });
});
