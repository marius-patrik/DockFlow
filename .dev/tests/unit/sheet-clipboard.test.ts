import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { autoSum } from '../../../packages/client/src/lib/auto-sum';
import { copyCells } from '../../../packages/client/src/lib/copy-cells';
import { cutCells } from '../../../packages/client/src/lib/cut-cells';
import { fillRange } from '../../../packages/client/src/lib/fill-range';
import { pasteCells } from '../../../packages/client/src/lib/paste-cells';
import { seriesFill } from '../../../packages/client/src/lib/series-fill';
import { shiftFormula } from '../../../packages/client/src/lib/shift-formula';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Clipboard');
  const sheet = wb.sheets[wb.sheetOrder[0] as string] as NonNullable<
    SheetWorkbook['sheets'][string]
  >;
  sheet.cellData = {
    '0': {
      '0': { v: 10, t: 2, s: { bg: { rgb: 'FFFF0000' }, n: { pattern: '0.00' }, bd: { t: {} } } },
      '1': { v: 20, t: 2 },
    },
    '1': {
      '0': { v: 30, t: 2, f: '=A1+B1' },
      '1': { v: 'text', t: 1 },
    },
  };
  return wb;
}

function cell(wb: SheetWorkbook, row: number, column: number) {
  const sheet = wb.sheets[wb.sheetOrder[0] as string] as NonNullable<
    SheetWorkbook['sheets'][string]
  >;
  return sheet.cellData[String(row)]?.[String(column)];
}

describe('sheet clipboard', () => {
  test('shiftFormula shifts relative refs, holds anchors, skips strings/functions', () => {
    expect(shiftFormula('=A1+$B$2+C$3+$D4', 2, 1)).toBe('=B3+$B$2+D$3+$D6');
    expect(shiftFormula('=LOG10(A1)&"B2"', 1, 1)).toBe('=LOG10(B2)&"B2"');
    expect(shiftFormula('=A1', -1, 0)).toBe('=#REF!');
  });

  test('copy then paste all shifts formulas', () => {
    const wb = workbook();
    const { payload } = copyCells(wb, { range: 'A1:B2' });
    expect(payload.cells).toHaveLength(4);
    const { workbook: next, pasted } = pasteCells(wb, { payload, destination: 'D4' });
    expect(pasted).toBe(4);
    expect(cell(next, 3, 3)?.v).toBe(10);
    expect(cell(next, 4, 3)?.f).toBe('=D4+E4');
  });

  test('paste modes: values, formats, number formats, except borders, link', () => {
    const wb = workbook();
    const { payload } = copyCells(wb, { range: 'A1:B2' });
    const values = pasteCells(wb, { payload, destination: 'D1', mode: 'values' }).workbook;
    expect(cell(values, 1, 3)?.f).toBeUndefined();
    expect(cell(values, 1, 3)?.v).toBe(30);

    const formats = pasteCells(wb, { payload, destination: 'D1', mode: 'formats' }).workbook;
    expect(cell(formats, 0, 3)?.v).toBeUndefined();
    expect(cell(formats, 0, 3)?.s).toBeDefined();

    const numFmt = pasteCells(wb, {
      payload,
      destination: 'D1',
      mode: 'valuesAndNumberFormats',
    }).workbook;
    expect(cell(numFmt, 0, 3)?.s).toEqual({ n: { pattern: '0.00' } });

    const noBorders = pasteCells(wb, {
      payload,
      destination: 'D1',
      mode: 'allExceptBorders',
    }).workbook;
    const style = cell(noBorders, 0, 3)?.s as Record<string, unknown>;
    expect(style.bd).toBeUndefined();
    expect(style.bg).toBeDefined();

    const link = pasteCells(wb, { payload, destination: 'D1', mode: 'link' }).workbook;
    expect(cell(link, 0, 3)?.f).toBe('=Sheet1!$A$1');
    expect(cell(link, 1, 4)?.f).toBe('=Sheet1!$B$2');
  });

  test('operations, skip blanks, transpose', () => {
    const wb = workbook();
    const { payload } = copyCells(wb, { range: 'A1:B1' });
    const added = pasteCells(wb, { payload, destination: 'A1', operation: 'add' }).workbook;
    expect(cell(added, 0, 0)?.v).toBe(20);
    expect(cell(added, 0, 1)?.v).toBe(40);
    const divided = pasteCells(wb, { payload, destination: 'A1', operation: 'divide' }).workbook;
    expect(cell(divided, 0, 0)?.v).toBe(1);

    const sparse = copyCells(wb, { range: 'A1:C1' }).payload;
    const skipped = pasteCells(wb, { payload: sparse, destination: 'A2', skipBlanks: true });
    expect(cell(skipped.workbook, 1, 2)).toBeUndefined();

    const transposed = pasteCells(wb, { payload, destination: 'D1', transpose: true }).workbook;
    expect(cell(transposed, 0, 3)?.v).toBe(10);
    expect(cell(transposed, 1, 3)?.v).toBe(20);
  });

  test('cut moves and clears source, overlap-safe', () => {
    const wb = workbook();
    const { workbook: next, moved } = cutCells(wb, { range: 'A1:B2', destination: 'B1' });
    expect(moved).toBe(4);
    expect(cell(next, 0, 0)).toBeUndefined();
    expect(cell(next, 0, 1)?.v).toBe(10);
    expect(cell(next, 1, 2)?.v).toBe('text');
  });

  test('fill four directions with reference adjustment', () => {
    const wb = workbook();
    const down = fillRange(wb, { range: 'A1:B3', direction: 'down' }).workbook;
    expect(cell(down, 2, 0)?.v).toBe(10);
    expect(cell(down, 2, 1)?.v).toBe(20);
    const right = fillRange(wb, { range: 'A1:C2', direction: 'right' }).workbook;
    expect(cell(right, 1, 2)?.f).toBe('=C1+D1');
    const up = fillRange(wb, { range: 'A1:B2', direction: 'up' }).workbook;
    expect(cell(up, 0, 0)?.v).toBe(30);
    const left = fillRange(wb, { range: 'A1:B2', direction: 'left' }).workbook;
    expect(cell(left, 0, 0)?.v).toBe(20);
  });

  test('series linear, growth, date weekday, stop', () => {
    const wb = workbook();
    const linear = seriesFill(wb, { range: 'A1:A4', type: 'linear', step: 5 }).workbook;
    expect(cell(linear, 3, 0)?.v).toBe(25);
    const growth = seriesFill(wb, { range: 'A1:A3', type: 'growth', step: 2 }).workbook;
    expect(cell(growth, 2, 0)?.v).toBe(40);
    const stopped = seriesFill(wb, { range: 'A1:A10', type: 'linear', step: 5, stop: 20 });
    expect(stopped.filled).toBe(2);

    const dated = blankWorkbook('Dates');
    const sheet = dated.sheets[dated.sheetOrder[0] as string] as NonNullable<
      SheetWorkbook['sheets'][string]
    >;
    // 2026-12-25 is a Friday; Excel serial 46381.
    sheet.cellData = { '0': { '0': { v: 46381, t: 2 } } };
    const weekdays = seriesFill(dated, {
      range: 'A1:A3',
      type: 'date',
      dateUnit: 'weekday',
    }).workbook;
    expect(cell(weekdays, 1, 0)?.v).toBe(46384); // Monday 2026-12-28
    expect(cell(weekdays, 2, 0)?.v).toBe(46385);
  });

  test('autoSum detects above then left, errors when none', () => {
    const wb = workbook();
    const above = autoSum(wb, { target: 'A3' });
    expect(above.formula).toBe('=SUM(A1:A2)');
    expect(cell(above.workbook, 2, 0)?.f).toBe('=SUM(A1:A2)');
    const left = autoSum(wb, { target: 'C1', fn: 'AVERAGE' });
    expect(left.formula).toBe('=AVERAGE(A1:B1)');
    expect(() => autoSum(wb, { target: 'E5' })).toThrow();
  });
});
