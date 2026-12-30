import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '../../../packages/client/src/lib/sheet-model';
import { calculateWorkbookNow } from '../../../packages/server/src/calculate-workbook-now';
import { calculationStatus } from '../../../packages/server/src/calculation-status';
import { dependencyOrder } from '../../../packages/server/src/dependency-order';
import { isDataTableFormula } from '../../../packages/server/src/is-data-table-formula';
import { isVolatileFormula } from '../../../packages/server/src/is-volatile-formula';
import { setCalculationSettings } from '../../../packages/server/src/set-calculation-settings';
import { workbookToXlsx } from '../../../packages/server/src/sheet-xlsx/workbook-to-xlsx';
import { xlsxToWorkbook } from '../../../packages/server/src/sheet-xlsx/xlsx-to-workbook';
import { blankWorkbook, type SheetWorkbook } from '../../../plugins/sheet/functions/sheet-model';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Calc');
  wb.sheets['sheet-1']!.cellData = {
    '0': { '0': { v: 2 }, '1': { f: '=A1*3', v: 0 }, '2': { f: '=B1+1', v: 0 } },
  };
  return wb;
}
const cell = (wb: SheetWorkbook, row: number, col: number) =>
  wb.sheets['sheet-1']!.cellData[String(row)]?.[String(col)];

describe('sheet calculation (slice 19)', () => {
  test('manual mode keeps stored values stale on auto, Calculate Now updates', () => {
    const { workbook: manual } = setCalculationSettings(workbook(), { mode: 'manual' });
    const status = calculationStatus(manual);
    expect(status.needsCalculation).toBe(true);
    expect(status.dirty.map((d) => d.ref)).toEqual(['B1', 'C1']);
    const auto = calculateWorkbookNow(manual, { trigger: 'auto' });
    expect(cell(auto.workbook, 0, 1)?.v).toBe(0);
    expect(auto.stats.calculated).toBe(0);
    const now = calculateWorkbookNow(manual);
    expect(cell(now.workbook, 0, 1)?.v).toBe(6);
    expect(cell(now.workbook, 0, 2)?.v).toBe(7);
    expect(now.stats.changed).toBe(2);
  });

  test('calculate sheet only writes that sheet; full recalc ignores seeds', () => {
    const wb = workbook();
    wb.sheetOrder.push('sheet-2');
    wb.sheets['sheet-2'] = {
      ...structuredClone(wb.sheets['sheet-1']!),
      id: 'sheet-2',
      name: 'Sheet2',
      cellData: { '0': { '0': { f: '=Sheet1!C1*10', v: 0 } } },
    };
    const sheetOnly = calculateWorkbookNow(wb, { scope: 'sheet', sheetName: 'Sheet2' });
    expect(sheetOnly.workbook.sheets['sheet-2']!.cellData['0']!['0']!.v).toBe(70);
    expect(cell(sheetOnly.workbook, 0, 1)?.v).toBe(0);
    const full = calculateWorkbookNow(wb, { scope: 'full' });
    expect(full.stats.scope).toBe('full');
    expect(cell(full.workbook, 0, 2)?.v).toBe(7);
  });

  test('automatic except data tables skips TABLE cells on auto trigger', () => {
    const wb = workbook();
    wb.sheets['sheet-1']!.cellData['1'] = { '0': { f: '=TABLE(A1)', v: 99 } };
    const { workbook: except } = setCalculationSettings(wb, {
      mode: 'autoExceptDataTables',
    });
    expect(isDataTableFormula('=TABLE(A1)')).toBe(true);
    const auto = calculateWorkbookNow(except, { trigger: 'auto' });
    expect(auto.stats.skippedDataTables).toBe(1);
    expect(cell(auto.workbook, 1, 0)?.v).toBe(99);
    const now = calculateWorkbookNow(except);
    expect(now.stats.skippedDataTables).toBe(0);
  });

  test('iterative calculation converges circular formulas to a fixed point', () => {
    const wb = blankWorkbook('Iterate');
    // A1 = B1/2 + 1, B1 = A1  =>  A1 = 2
    wb.sheets['sheet-1']!.cellData = {
      '0': { '0': { f: '=B1/2+1', v: 0 }, '1': { f: '=A1', v: 0 } },
    };
    const off = calculateWorkbookNow(wb);
    expect(off.stats.errors.map((e) => e.error)).toContain('#CYCLE!');
    const { workbook: on } = setCalculationSettings(wb, {
      iterate: true,
      maxIterations: 100,
      maxChange: 0.001,
    });
    const result = calculateWorkbookNow(on);
    expect(result.stats.converged).toBe(true);
    expect(result.stats.iterations).toBeGreaterThan(1);
    expect(cell(result.workbook, 0, 0)?.v as number).toBeCloseTo(2, 2);
    const capped = calculateWorkbookNow(
      setCalculationSettings(wb, { iterate: true, maxIterations: 2, maxChange: 1e-12 }).workbook,
    );
    expect(capped.stats.converged).toBe(false);
    expect(capped.stats.iterations).toBe(2);
  });

  test('volatile detection, dirty tracking and dependency levels', () => {
    expect(isVolatileFormula('=NOW()')).toBe(true);
    expect(isVolatileFormula('=RAND()+A1')).toBe(true);
    expect(isVolatileFormula('="NOW()"')).toBe(false);
    expect(isVolatileFormula('=SUM(A1:A2)')).toBe(false);
    const wb = workbook();
    wb.sheets['sheet-1']!.cellData['1'] = { '0': { f: '=TODAY()', v: 1 } };
    const status = calculationStatus(wb);
    expect(status.volatile).toEqual(['Sheet1!A2']);
    expect(status.dirty.map((d) => d.ref)).toContain('A2');
    const { order, levels } = dependencyOrder(workbook());
    expect(order.map((c) => c.ref)).toEqual(['B1', 'C1']);
    expect(levels).toEqual([['Sheet1!B1'], ['Sheet1!C1']]);
  });

  test('precision as displayed rounds results to the format decimals', () => {
    const wb = blankWorkbook('Precision');
    wb.styles = { money: { n: { pattern: '0.00' } } };
    wb.sheets['sheet-1']!.cellData = {
      '0': {
        '0': { f: '=1/3', s: 'money' },
        '1': { f: '=A1*3' },
      },
    };
    const plain = calculateWorkbookNow(wb);
    expect(cell(plain.workbook, 0, 1)?.v).toBeCloseTo(1, 10);
    const { workbook: precise } = setCalculationSettings(wb, {
      precisionAsDisplayed: true,
    });
    const result = calculateWorkbookNow(precise);
    expect(cell(result.workbook, 0, 0)?.v).toBe(0.33);
    expect(cell(result.workbook, 0, 1)?.v).toBeCloseTo(0.99, 10);
  });

  test('1904 date system shifts serials by 1462 days', () => {
    const wb = blankWorkbook('Dates');
    wb.sheets['sheet-1']!.cellData = {
      '0': { '0': { f: '=DATE(2026,1,1)' }, '1': { f: '=YEAR(A1)' } },
    };
    const base = calculateWorkbookNow(wb);
    const { workbook: shifted } = setCalculationSettings(wb, { date1904: true });
    const result = calculateWorkbookNow(shifted);
    expect(
      (cell(base.workbook, 0, 0)?.v as number) - (cell(result.workbook, 0, 0)?.v as number),
    ).toBe(1462);
    expect(cell(result.workbook, 0, 1)?.v).toBe(2026);
  });

  test('external links detected with prompt decision from the setting', () => {
    const wb = workbook();
    wb.sheets['sheet-1']!.cellData['1'] = { '0': { f: "='[Budget.xlsx]Sheet1'!A1" } };
    expect(calculationStatus(wb).externalLinks).toEqual(['Budget.xlsx']);
    expect(calculationStatus(wb).externalLinkPrompt).toBe('update');
    const ask = setCalculationSettings(wb, { externalLinkUpdate: 'manual' }).workbook;
    expect(calculationStatus(ask).externalLinkPrompt).toBe('ask');
    const never = setCalculationSettings(wb, { externalLinkUpdate: 'never' }).workbook;
    expect(calculationStatus(never).externalLinkPrompt).toBe('keepStored');
  });

  test('progress callback and abort signal cancel a long calculation', () => {
    const wb = workbook();
    let progress = 0;
    const done = calculateWorkbookNow(wb, { onProgress: () => progress++ });
    expect(progress).toBe(done.stats.formulaCells);
    const controller = new AbortController();
    controller.abort();
    const cancelled = calculateWorkbookNow(wb, { signal: controller.signal });
    expect(cancelled.stats.cancelled).toBe(true);
    expect(cancelled.stats.calculated).toBe(0);
  });

  test('xlsx round-trips calcPr and date1904', async () => {
    const { workbook: configured } = setCalculationSettings(workbook(), {
      mode: 'manual',
      iterate: true,
      maxIterations: 250,
      maxChange: 0.01,
      date1904: true,
      fullCalcOnLoad: true,
    });
    const bytes = await workbookToXlsx(configured);
    const back = await xlsxToWorkbook(bytes, 'Calc');
    expect(back.calculation.mode).toBe('manual');
    expect(back.calculation.iterate).toBe(true);
    expect(back.calculation.maxIterations).toBe(250);
    expect(back.calculation.maxChange).toBeCloseTo(0.01);
    expect(back.calculation.date1904).toBe(true);
    expect(back.calculation.fullCalcOnLoad).toBe(true);
  });
});
