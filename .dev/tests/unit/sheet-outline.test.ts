import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { applySubtotals } from '../../../packages/client/src/lib/apply-subtotals';
import { autoOutline } from '../../../packages/client/src/lib/auto-outline';
import { clearOutline } from '../../../packages/client/src/lib/clear-outline';
import { groupRange } from '../../../packages/client/src/lib/group-range';
import { outlineInfo } from '../../../packages/client/src/lib/outline-info';
import { removeSubtotals } from '../../../packages/client/src/lib/remove-subtotals';
import { setGroupCollapsed } from '../../../packages/client/src/lib/set-group-collapsed';
import { setOutlineSettings } from '../../../packages/client/src/lib/set-outline-settings';
import { showOutlineLevel } from '../../../packages/client/src/lib/show-outline-level';
import { ungroupRange } from '../../../packages/client/src/lib/ungroup-range';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Outline');
  const sheet = wb.sheets[wb.sheetOrder[0] as string];
  if (!sheet) throw new Error('no sheet');
  const rows: (string | number)[][] = [
    ['Region', 'Qty'],
    ['North', 10],
    ['North', 20],
    ['South', 5],
    ['South', 7],
    ['South', 8],
  ];
  rows.forEach((row, r) => {
    sheet.cellData[String(r)] = {};
    row.forEach((value, c) => {
      (sheet.cellData[String(r)] as Record<string, { v: string | number }>)[String(c)] = {
        v: value,
      };
    });
  });
  return wb;
}

const sheetOf = (wb: SheetWorkbook) =>
  wb.sheets[wb.sheetOrder[0] as string] as NonNullable<SheetWorkbook['sheets'][string]>;

describe('sheet outline', () => {
  test('group, collapse hides detail, expand restores', () => {
    const grouped = groupRange(workbook(), { range: 'A2:A3', axis: 'rows' });
    expect(grouped.info.rowGroups).toHaveLength(1);
    expect(grouped.info.rowGroups[0]).toMatchObject({
      summaryIndex: 3,
      detailStart: 1,
      detailEnd: 2,
      level: 1,
      collapsed: false,
    });
    const collapsed = setGroupCollapsed(grouped.workbook, {
      axis: 'rows',
      summaryIndex: 3,
      collapsed: true,
    });
    expect(sheetOf(collapsed.workbook).rowData['1']?.hd).toBe(1);
    expect(sheetOf(collapsed.workbook).rowData['2']?.hd).toBe(1);
    const expanded = setGroupCollapsed(collapsed.workbook, {
      axis: 'rows',
      summaryIndex: 3,
      collapsed: false,
    });
    expect(sheetOf(expanded.workbook).rowData['1']?.hd).toBeUndefined();
  });

  test('nested groups, level buttons, ungroup, clear', () => {
    let wb = groupRange(workbook(), { range: 'A2:A6', axis: 'rows' }).workbook;
    wb = groupRange(wb, { range: 'A2:A3', axis: 'rows' }).workbook;
    expect(outlineInfo(wb).maxRowLevel).toBe(2);
    const level1 = showOutlineLevel(wb, { axis: 'rows', level: 1 });
    expect(sheetOf(level1.workbook).rowData['1']?.hd).toBe(1);
    expect(sheetOf(level1.workbook).rowData['5']?.hd).toBe(1);
    const level2 = showOutlineLevel(wb, { axis: 'rows', level: 2 });
    expect(sheetOf(level2.workbook).rowData['1']?.hd).toBe(1);
    expect(sheetOf(level2.workbook).rowData['4']?.hd).toBeUndefined();
    const all = showOutlineLevel(wb, { axis: 'rows', level: 8 });
    expect(sheetOf(all.workbook).rowData['1']?.hd).toBeUndefined();
    const ungrouped = ungroupRange(wb, { range: 'A2:A3', axis: 'rows' });
    expect(outlineInfo(ungrouped.workbook).maxRowLevel).toBe(1);
    const cleared = clearOutline(wb);
    expect(cleared.info.rowGroups).toHaveLength(0);
  });

  test('column groups and summary-above setting', () => {
    const grouped = groupRange(workbook(), { range: 'B1:B1', axis: 'columns' });
    expect(grouped.info.columnGroups[0]).toMatchObject({ summaryIndex: 2, detailStart: 1 });
    const above = setOutlineSettings(workbook(), { summaryBelow: false, showSymbols: false });
    const groupedAbove = groupRange(above.workbook, { range: 'A3:A4', axis: 'rows' });
    expect(groupedAbove.info.rowGroups[0]).toMatchObject({
      summaryIndex: 1,
      detailStart: 2,
      detailEnd: 3,
    });
    expect(groupedAbove.info.settings.showSymbols).toBe(false);
  });

  test('auto outline from summary formulas, nested', () => {
    const wb = workbook();
    const sheet = sheetOf(wb);
    sheet.cellData['3'] = { '0': { v: 'North Total' }, '1': { f: '=SUM(B2:B3)' } };
    sheet.cellData['6'] = { '0': { v: 'All' }, '1': { f: '=SUM(B2:B6)' } };
    const result = autoOutline(wb);
    expect(result.groups).toBe(2);
    expect(sheetOf(result.workbook).outline.rowLevels['1']).toBe(2);
    expect(sheetOf(result.workbook).outline.rowLevels['4']).toBe(1);
  });

  test('subtotals insert rows, formulas, outline; remove restores', () => {
    const result = applySubtotals(workbook(), {
      range: 'A1:B6',
      groupByColumn: 'Region',
      columns: ['Qty'],
      pageBreakBetween: true,
    });
    expect(result.groups).toBe(2);
    const sheet = sheetOf(result.workbook);
    expect(sheet.cellData['3']?.['0']?.v).toBe('North Total');
    expect(sheet.cellData['3']?.['1']?.f).toBe('=SUBTOTAL(109,B2:B3)');
    expect(sheet.cellData['7']?.['0']?.v).toBe('South Total');
    expect(sheet.cellData['7']?.['1']?.f).toBe('=SUBTOTAL(109,B5:B7)');
    expect(sheet.cellData['8']?.['0']?.v).toBe('Grand Total');
    expect(sheet.cellData['8']?.['1']?.f).toBe('=SUBTOTAL(109,B2:B8)');
    expect(sheet.outline.rowLevels['1']).toBe(2);
    expect(sheet.outline.rowLevels['3']).toBe(1);
    expect(sheet.outline.rowBreaks).toContain(4);
    expect(result.info.maxRowLevel).toBe(2);

    const removed = removeSubtotals(result.workbook);
    expect(removed.removed).toBe(3);
    const restored = sheetOf(removed.workbook);
    expect(restored.cellData['5']?.['0']?.v).toBe('South');
    expect(restored.cellData['6']).toBeUndefined();
    expect(removed.info.rowGroups).toHaveLength(0);
  });

  test('subtotals summary above, replace does not stack', () => {
    const above = applySubtotals(workbook(), {
      range: 'A1:B6',
      groupByColumn: 'A',
      columns: ['B'],
      fn: 'average',
      summaryBelow: false,
    });
    const sheet = sheetOf(above.workbook);
    expect(sheet.cellData['1']?.['0']?.v).toBe('Grand Total');
    expect(sheet.cellData['2']?.['0']?.v).toBe('North Total');
    expect(sheet.cellData['2']?.['1']?.f).toBe('=SUBTOTAL(101,B4:B5)');
    const again = applySubtotals(above.workbook, {
      range: 'A1:B9',
      groupByColumn: 'A',
      columns: ['B'],
      summaryBelow: false,
    });
    const labels = Object.values(sheetOf(again.workbook).cellData).filter((cols) =>
      Object.values(cols).some((c) => c.v === 'Grand Total'),
    );
    expect(labels).toHaveLength(1);
  });
});
