import { describe, expect, test } from 'bun:test';
import { calculateWorkbook } from '../../../packages/server/src/sheet-calc';
import { workbookToXlsx } from '../../../packages/server/src/sheet-xlsx/workbook-to-xlsx';
import { xlsxToWorkbook } from '../../../packages/server/src/sheet-xlsx/xlsx-to-workbook';
import { blankWorkbook, type SheetWorkbook } from '../../../plugins/sheet/functions/sheet-model';
import {
  convertTableToRange,
  createTable,
  expandStructuredReferences,
  listTables,
  removeTableDuplicates,
  renameTable,
  resizeTable,
  setCalculatedColumn,
  setTableOptions,
  setTableTotal,
} from '../../../plugins/sheet/functions/sheet-tables';

function salesWorkbook(): SheetWorkbook {
  const wb = blankWorkbook('Sales');
  const sheet = wb.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
  const rows: (string | number)[][] = [
    ['Item', 'Qty', 'Price'],
    ['Apple', 2, 10],
    ['Pear', 3, 5],
    ['Apple', 2, 10],
  ];
  rows.forEach((row, r) => {
    sheet.cellData[String(r)] = {};
    row.forEach((v, c) => {
      (sheet.cellData[String(r)] as Record<string, unknown>)[String(c)] = { v };
    });
  });
  return wb;
}
function cell(wb: SheetWorkbook, row: number, col: number) {
  return wb.sheets['sheet-1']?.cellData[String(row)]?.[String(col)];
}
function computed(wb: SheetWorkbook, ref: string) {
  return calculateWorkbook(wb).find((c) => c.ref === ref);
}

describe('sheet tables', () => {
  test('create with headers: name, filter, style, list', () => {
    const { workbook, table } = createTable(salesWorkbook(), { range: 'A1:C4' });
    expect(table.name).toBe('Table1');
    expect(table.range).toBe('A1:C4');
    expect(table.columns.map((c) => c.name)).toEqual(['Item', 'Qty', 'Price']);
    expect(table.dataRows).toBe(3);
    const sheet = workbook.sheets['sheet-1'];
    expect(sheet?.autoFilter?.range).toEqual({
      startRow: 0,
      startColumn: 0,
      endRow: 3,
      endColumn: 2,
    });
    expect(listTables(workbook).tables).toHaveLength(1);
  });

  test('create without headers inserts ColumnN header row', () => {
    const wb = salesWorkbook();
    const { workbook, table } = createTable(wb, { range: 'A2:C4', hasHeaders: false });
    expect(table.columns.map((c) => c.name)).toEqual(['Column1', 'Column2', 'Column3']);
    expect(table.range).toBe('A2:C5');
    expect(cell(workbook, 1, 0)?.v).toBe('Column1');
    expect(cell(workbook, 2, 0)?.v).toBe('Apple');
  });

  test('blank and duplicate headers are repaired', () => {
    const wb = salesWorkbook();
    (
      wb.sheets['sheet-1'] as never as { cellData: Record<string, Record<string, { v: string }>> }
    ).cellData['0'] = { '0': { v: 'Qty' }, '1': { v: 'Qty' }, '2': { v: '' } };
    const { table } = createTable(wb, { range: 'A1:C4' });
    expect(table.columns.map((c) => c.name)).toEqual(['Qty', 'Qty2', 'Column3']);
  });

  test('overlap and merged cells are refused', () => {
    const { workbook } = createTable(salesWorkbook(), { range: 'A1:C4' });
    expect(() => createTable(workbook, { range: 'B2:D5' })).toThrow(/overlaps/);
    const wb = salesWorkbook();
    (wb.sheets['sheet-1'] as { mergeData: unknown[] }).mergeData = [
      { startRow: 0, startColumn: 0, endRow: 0, endColumn: 1 },
    ];
    expect(() => createTable(wb, { range: 'A1:C4' })).toThrow(/merged/);
  });

  test('structured references calculate: column, this-row, totals, all', () => {
    let { workbook } = createTable(salesWorkbook(), { range: 'A1:C4', name: 'Sales' });
    workbook = setTableOptions(workbook, { tableName: 'Sales', totalRow: true }).workbook;
    const sheet = workbook.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
    sheet.cellData['0'] = { ...sheet.cellData['0'], '4': { f: '=SUM(Sales[Qty])' } };
    sheet.cellData['1'] = {
      ...sheet.cellData['1'],
      '3': { f: '=[@Qty]*[@Price]' },
      '4': { f: '=Sales[#Totals]' },
    };
    expect(computed(workbook, 'E1')?.value).toBe(7);
    expect(computed(workbook, 'D2')?.value).toBe(20);
    // Totals row: label + SUM(Price) in last column.
    expect(cell(workbook, 4, 0)?.v).toBe('Total');
    expect(cell(workbook, 4, 2)?.f).toBe('=SUBTOTAL(109,Sales[Price])');
    expect(computed(workbook, 'C5')?.value).toBe(25);
    expect(expandStructuredReferences('SUM(Sales[[#Data],[Qty]])', workbook, 'sheet-1')).toBe(
      'SUM(Sheet1!$B$2:$B$4)',
    );
    expect(expandStructuredReferences('Sales[[Qty]:[Price]]', workbook, 'sheet-1')).toBe(
      'Sheet1!$B$2:$C$4',
    );
    expect(() => expandStructuredReferences('Sales[Nope]', workbook, 'sheet-1')).toThrow('#REF!');
  });

  test('rename rewrites structured references', () => {
    let { workbook } = createTable(salesWorkbook(), { range: 'A1:C4', name: 'Sales' });
    const sheet = workbook.sheets['sheet-1'] as NonNullable<SheetWorkbook['sheets'][string]>;
    sheet.cellData['0'] = { ...sheet.cellData['0'], '4': { f: '=SUM(Sales[Qty])' } };
    workbook = renameTable(workbook, { tableName: 'Sales', newName: 'Orders' }).workbook;
    expect(cell(workbook, 0, 4)?.f).toBe('=SUM(Orders[Qty])');
    expect(computed(workbook, 'E1')?.value).toBe(7);
    expect(() => renameTable(workbook, { tableName: 'Orders', newName: 'A1' })).toThrow();
  });

  test('total aggregate dropdown writes SUBTOTAL; label and custom', () => {
    let { workbook } = createTable(salesWorkbook(), { range: 'A1:C4', name: 'Sales' });
    workbook = setTableTotal(workbook, {
      tableName: 'Sales',
      column: 'Qty',
      totalFunction: 'average',
    }).workbook;
    expect(cell(workbook, 4, 1)?.f).toBe('=SUBTOTAL(101,Sales[Qty])');
    expect(computed(workbook, 'B5')?.value).toBeCloseTo(7 / 3);
    workbook = setTableTotal(workbook, {
      tableName: 'Sales',
      column: 'Price',
      formula: '=SUM(Sales[Price])*2',
      totalFunction: 'custom',
    }).workbook;
    expect(computed(workbook, 'C5')?.value).toBe(50);
    workbook = setTableOptions(workbook, { tableName: 'Sales', totalRow: false }).workbook;
    expect(listTables(workbook).tables[0]?.range).toBe('A1:C4');
    expect(cell(workbook, 4, 1)?.f).toBeUndefined();
  });

  test('calculated column fills data rows and reports exceptions', () => {
    let { workbook } = createTable(salesWorkbook(), { range: 'A1:C4', name: 'Sales' });
    const result = setCalculatedColumn(workbook, {
      tableName: 'Sales',
      column: 'Price',
      formula: '=[@Qty]*2',
    });
    workbook = result.workbook;
    expect(result.filled).toBe(3);
    expect(result.exceptions).toEqual(['C2', 'C3', 'C4']);
    expect(computed(workbook, 'C2')?.value).toBe(4);
    expect(computed(workbook, 'C3')?.value).toBe(6);
  });

  test('remove duplicates compacts and shrinks', () => {
    const { workbook } = createTable(salesWorkbook(), { range: 'A1:C4', name: 'Sales' });
    const result = removeTableDuplicates(workbook, { tableName: 'Sales' });
    expect(result.removed).toBe(1);
    expect(result.table.range).toBe('A1:C3');
    expect(cell(result.workbook, 2, 0)?.v).toBe('Pear');
  });

  test('resize and convert to range', () => {
    let { workbook } = createTable(salesWorkbook(), { range: 'A1:C4', name: 'Sales' });
    const resized = resizeTable(workbook, { tableName: 'Sales', range: 'A1:D5' });
    workbook = resized.workbook;
    expect(resized.table.columns).toHaveLength(4);
    expect(resized.table.columns[3]?.name).toBe('Column4');
    const converted = convertTableToRange(workbook, { tableName: 'Sales' });
    expect(listTables(converted.workbook).tables).toHaveLength(0);
    expect(converted.workbook.sheets['sheet-1']?.autoFilter).toBeUndefined();
    expect(cell(converted.workbook, 0, 0)?.v).toBe('Item');
  });

  test('xlsx round-trip keeps the table object', async () => {
    let { workbook } = createTable(salesWorkbook(), {
      range: 'A1:C4',
      name: 'Sales',
      styleId: 'medium-9',
    });
    workbook = setTableOptions(workbook, { tableName: 'Sales', totalRow: true }).workbook;
    const bytes = await workbookToXlsx(workbook);
    const back = await xlsxToWorkbook(bytes, 'round-trip');
    const tables = listTables(back).tables;
    expect(tables).toHaveLength(1);
    expect(tables[0]?.name).toBe('Sales');
    expect(tables[0]?.range).toBe('A1:C5');
    expect(tables[0]?.totalRow).toBe(true);
    expect(tables[0]?.styleId).toBe('medium-9');
    expect(tables[0]?.columns.map((c) => c.name)).toEqual(['Item', 'Qty', 'Price']);
  });
});
