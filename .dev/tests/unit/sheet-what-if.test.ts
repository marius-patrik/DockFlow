import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { consolidate } from '../../../packages/server/src/consolidate';
import { dataTable } from '../../../packages/server/src/data-table';
import { deleteScenario } from '../../../packages/server/src/delete-scenario';
import { flashFill } from '../../../packages/server/src/flash-fill';
import { goalSeek } from '../../../packages/server/src/goal-seek';
import { mergeScenarios } from '../../../packages/server/src/merge-scenarios';
import { scenarioSummary } from '../../../packages/server/src/scenario-summary';
import { showScenario } from '../../../packages/server/src/show-scenario';
import { upsertScenario } from '../../../packages/server/src/upsert-scenario';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('WhatIf');
  wb.sheets['sheet-1']!.cellData = {
    '0': { '0': { v: 2 }, '1': { f: '=A1*3+1', v: 7 } },
  };
  return wb;
}
const cell = (wb: SheetWorkbook, row: number, col: number) =>
  wb.sheets['sheet-1']!.cellData[String(row)]?.[String(col)];

describe('sheet what-if (slice 20)', () => {
  test('goal seek solves linear and reports iterations', () => {
    const result = goalSeek(workbook(), { setCell: 'B1', toValue: 22, byChangingCell: 'A1' });
    expect(result.found).toBe(true);
    expect(result.changingValue).toBeCloseTo(7, 6);
    expect(cell(result.workbook, 0, 0)?.v).toBeCloseTo(7, 6);
    expect(cell(result.workbook, 0, 1)?.v).toBeCloseTo(22, 6);
  });

  test('goal seek solves non-linear, rejects bad cells', () => {
    const wb = workbook();
    wb.sheets['sheet-1']!.cellData['0']!['1'] = { f: '=A1^2', v: 4 };
    const result = goalSeek(wb, { setCell: 'Sheet1!B1', toValue: 81, byChangingCell: 'A1' });
    expect(result.found).toBe(true);
    expect(Math.abs(result.changingValue)).toBeCloseTo(9, 4);
    expect(() => goalSeek(workbook(), { setCell: 'A1', toValue: 1, byChangingCell: 'A1' })).toThrow(
      'formula',
    );
    expect(() => goalSeek(workbook(), { setCell: 'B1', toValue: 1, byChangingCell: 'B1' })).toThrow(
      'must not',
    );
  });

  test('goal seek leaves the changing cell alone when already solved or unsolvable', () => {
    const constant = workbook();
    constant.sheets['sheet-1']!.cellData['0']!['1'] = { f: '=5', v: 5 };
    const solved = goalSeek(constant, { setCell: 'B1', toValue: 5, byChangingCell: 'A1' });
    expect(solved.found).toBe(true);
    expect(solved.iterations).toBe(0);
    expect(solved.changingValue).toBe(2);
    expect(cell(solved.workbook, 0, 0)?.v).toBe(2);

    // Callers apply the returned workbook unconditionally, so a failed
    // seek must not write back the last (wrong) secant iterate.
    const failed = goalSeek(constant, { setCell: 'B1', toValue: 9, byChangingCell: 'A1' });
    expect(failed.found).toBe(false);
    expect(failed.changingValue).toBe(2);
    expect(failed.resultValue).toBe(5);
    expect(cell(failed.workbook, 0, 0)?.v).toBe(2);
    expect(() =>
      goalSeek(workbook(), { setCell: 'B1', toValue: Number.NaN, byChangingCell: 'A1' }),
    ).toThrow('finite');
  });

  test('data table one-variable column writes TABLE formulas + values', () => {
    const { workbook: out, cells } = dataTable(workbook(), {
      resultCell: 'B1',
      destination: 'D1',
      columnInputCell: 'A1',
      columnValues: [1, 2, 3],
    });
    expect(cells).toBe(3);
    expect(cell(out, 0, 3)?.f).toBe('=B1');
    expect(cell(out, 1, 3)?.v).toBe(1);
    expect(cell(out, 1, 4)?.f).toBe('=TABLE(,A1)');
    expect(cell(out, 1, 4)?.v).toBe(4);
    expect(cell(out, 3, 4)?.v).toBe(10);
  });

  test('data table two-variable grid', () => {
    const wb = workbook();
    wb.sheets['sheet-1']!.cellData['1'] = { '0': { v: 10 } };
    wb.sheets['sheet-1']!.cellData['0']!['1'] = { f: '=A1*A2', v: 20 };
    const { workbook: out, cells } = dataTable(wb, {
      resultCell: 'B1',
      destination: 'D1',
      rowInputCell: 'A2',
      columnInputCell: 'A1',
      rowValues: [10, 20],
      columnValues: [2, 3],
    });
    expect(cells).toBe(4);
    expect(cell(out, 1, 4)?.v).toBe(20);
    expect(cell(out, 1, 5)?.v).toBe(40);
    expect(cell(out, 2, 4)?.v).toBe(30);
    expect(cell(out, 2, 5)?.f).toBe('=TABLE(A2,A1)');
  });

  test('data table qualifies cross-sheet input cells in TABLE formulas', () => {
    const wb = workbook();
    const inputs = structuredClone(wb.sheets['sheet-1']!);
    inputs.id = 'sheet-2';
    inputs.name = 'My Inputs';
    inputs.cellData = { '0': { '0': { v: 2 } } };
    wb.sheets['sheet-2'] = inputs;
    wb.sheetOrder.push('sheet-2');
    wb.sheets['sheet-1']!.cellData['0']!['1'] = { f: "='My Inputs'!A1*3", v: 6 };
    const { workbook: out } = dataTable(wb, {
      resultCell: 'B1',
      destination: 'D1',
      columnInputCell: "'My Inputs'!A1",
      columnValues: [1, 2],
    });
    expect(cell(out, 1, 4)?.f).toBe("=TABLE(,'My Inputs'!A1)");
    expect(cell(out, 1, 4)?.v).toBe(3);
    expect(cell(out, 2, 4)?.v).toBe(6);
  });

  test('consolidate accepts quoted sheet names with spaces, refuses 3D ranges', () => {
    const wb = workbook();
    wb.sheets['sheet-1']!.name = 'My Sheet';
    wb.sheets['sheet-1']!.cellData = { '0': { '0': { v: 1 }, '1': { v: 2 } } };
    const { workbook: out } = consolidate(wb, {
      function: 'sum',
      references: ["'My Sheet'!A1:B1"],
      destination: 'D1',
      createLinks: true,
    });
    expect(cell(out, 0, 3)?.v).toBe(1);
    expect(cell(out, 0, 3)?.f).toContain("'My Sheet'!A1");
    const other = structuredClone(wb.sheets['sheet-1']!);
    other.id = 'sheet-2';
    other.name = 'Other';
    wb.sheets['sheet-2'] = other;
    wb.sheetOrder.push('sheet-2');
    expect(() =>
      consolidate(wb, {
        function: 'sum',
        references: ["'My Sheet'!A1:Other!B1"],
        destination: 'D1',
      }),
    ).toThrow('multiple sheets');
  });

  test('scenarios add/show/delete/merge/summary', () => {
    const scenario = {
      id: 's1',
      name: 'High',
      sheetId: 'sheet-1',
      changingCells: [{ ref: 'A1', value: 10 }],
      resultCells: ['B1'],
    };
    const added = upsertScenario(workbook(), scenario).workbook;
    expect(added.scenarios).toHaveLength(1);
    const shown = showScenario(added, 's1').workbook;
    expect(cell(shown, 0, 0)?.v).toBe(10);
    expect(cell(shown, 0, 1)?.v).toBe(31);
    expect(() => upsertScenario(added, { ...scenario, id: 's2' })).toThrow('already exists');
    const merged = mergeScenarios(added, added);
    expect(merged.merged).toBe(1);
    expect(merged.workbook.scenarios[1]?.name).toBe('High (2)');
    const summary = scenarioSummary(added, ['B1']);
    expect(summary.sheetName).toBe('Scenario Summary');
    const summarySheet = Object.values(summary.workbook.sheets).find(
      (s) => s.name === 'Scenario Summary',
    );
    const flat = Object.values(summarySheet?.cellData ?? {}).flatMap((row) =>
      Object.values(row).map((c) => c.v),
    );
    expect(flat).toContain('High');
    expect(flat).toContain(31);
    expect(deleteScenario(added, 's1').deleted).toBe(true);
  });

  test('consolidate by labels with links', () => {
    const wb = blankWorkbook('Consolidate');
    wb.sheets['sheet-1']!.cellData = {
      '0': { '0': { v: 'Item' }, '1': { v: 'Jan' }, '2': { v: 'Feb' } },
      '1': { '0': { v: 'Apples' }, '1': { v: 3 }, '2': { v: 4 } },
      '2': { '0': { v: 'Pears' }, '1': { v: 5 }, '2': { v: 6 } },
      '4': { '0': { v: 'Item' }, '1': { v: 'Feb' }, '2': { v: 'Jan' } },
      '5': { '0': { v: 'Apples' }, '1': { v: 10 }, '2': { v: 20 } },
    };
    const {
      workbook: out,
      rows,
      columns,
    } = consolidate(wb, {
      function: 'sum',
      references: ['A1:C3', 'A5:C6'],
      destination: 'E1',
      topRow: true,
      leftColumn: true,
      createLinks: true,
    });
    expect(rows).toBe(2);
    expect(columns).toBe(2);
    expect(cell(out, 0, 5)?.v).toBe('Jan');
    expect(cell(out, 1, 4)?.v).toBe('Apples');
    expect(cell(out, 1, 5)?.v).toBe(23);
    expect(cell(out, 1, 5)?.f).toContain('SUM(');
    expect(cell(out, 1, 6)?.v).toBe(14);
    expect(cell(out, 2, 5)?.v).toBe(5);
  });

  test('flash fill extracts, concatenates, cases and reports unmatched', () => {
    const extract = flashFill({
      examples: [{ source: 'Alex Morgan', filled: 'Morgan' }],
      sources: ['Anna Novak', 'Single'],
    });
    expect(extract.values).toEqual(['Novak', null]);
    expect(extract.unmatched).toEqual([1]);
    const email = flashFill({
      examples: [{ source: 'alex', filled: 'alex@example.com' }],
      sources: ['anna'],
    });
    expect(email.values).toEqual(['anna@example.com']);
    const upper = flashFill({
      examples: [{ source: 'abc', filled: 'ABC' }],
      sources: ['def'],
    });
    expect(upper.pattern).toBe('uppercase');
    expect(upper.values).toEqual(['DEF']);
    const none = flashFill({
      examples: [{ source: 'abc', filled: 'xyz' }],
      sources: ['def'],
    });
    expect(none.matched).toBe(0);
    expect(none.unmatched).toEqual([0]);
  });
});
