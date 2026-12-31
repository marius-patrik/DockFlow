import { describe, expect, test } from 'bun:test';
import {
  blankOutline,
  blankPageSetup,
  blankWorkbook,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { clearRange } from '../../../packages/client/src/lib/clear-range';
import { copySheet } from '../../../packages/client/src/lib/copy-sheet';
import { deleteCells } from '../../../packages/client/src/lib/delete-cells';
import { deleteColumns } from '../../../packages/client/src/lib/delete-columns';
import { deleteRows } from '../../../packages/client/src/lib/delete-rows';
import { deleteSheet } from '../../../packages/client/src/lib/delete-sheet';
import { insertCells } from '../../../packages/client/src/lib/insert-cells';
import { insertColumns } from '../../../packages/client/src/lib/insert-columns';
import { insertRows } from '../../../packages/client/src/lib/insert-rows';
import { insertSheet } from '../../../packages/client/src/lib/insert-sheet';
import { moveSheet } from '../../../packages/client/src/lib/move-sheet';
import { renameSheet } from '../../../packages/client/src/lib/rename-sheet';
import { setColumnWidth } from '../../../packages/client/src/lib/set-column-width';
import { setHidden } from '../../../packages/client/src/lib/set-hidden';
import { setRowHeight } from '../../../packages/client/src/lib/set-row-height';
import { setSheetHidden } from '../../../packages/client/src/lib/set-sheet-hidden';
import { setSheetTabColor } from '../../../packages/client/src/lib/set-sheet-tab-color';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Structure');
  const sheet = wb.sheets[wb.sheetOrder[0] as string] as NonNullable<
    SheetWorkbook['sheets'][string]
  >;
  sheet.name = 'Data';
  sheet.cellData = {
    '0': { '0': { v: 10, t: 2 }, '1': { v: 20, t: 2 } },
    '1': { '0': { v: 30, t: 2 }, '1': { v: 'a longer piece of text', t: 1 } },
    '2': { '0': { v: 60, t: 2, f: '=SUM(A1:A2)' }, '1': { v: 10, t: 2, f: '=$A$1+Data!B1' } },
    '4': { '0': { v: 10, t: 2, f: '=A1' } },
  };
  sheet.mergeData = [{ startRow: 0, startColumn: 3, endRow: 1, endColumn: 4 }];
  sheet.conditionalFormats = [
    {
      range: { startRow: 0, startColumn: 0, endRow: 2, endColumn: 0 },
      type: 'cellIs',
      operator: 'greaterThan',
      formulae: ['5'],
      priority: 1,
      style: {},
    },
  ];
  sheet.dataValidations = [
    {
      range: { startRow: 1, startColumn: 1, endRow: 3, endColumn: 1 },
      type: 'whole',
      operator: 'between',
      formulae: ['1', '9'],
      allowBlank: true,
    },
  ];
  sheet.autoFilter = {
    range: { startRow: 0, startColumn: 0, endRow: 2, endColumn: 1 },
    criteria: [{ column: 1, kind: 'contains', values: [], value: 'x' }],
  };
  wb.definedNames = [{ name: 'Total', refersTo: 'Data!$A$3' }];
  // Second sheet referencing the first.
  const otherId = 'sheet-other';
  wb.sheets[otherId] = {
    id: otherId,
    name: 'Summary',
    rowCount: 1000,
    columnCount: 26,
    cellData: { '0': { '0': { v: 60, t: 2, f: '=Data!A3+SUM(Data!A1:A2)' } } },
    mergeData: [],
    rowData: {},
    columnData: {},
    conditionalFormats: [],
    tables: [],
    outline: blankOutline(),
    hyperlinks: [],
    pageSetup: blankPageSetup(),
    showFormulas: false,
    charts: [],
    dataValidations: [],
  };
  wb.sheetOrder.push(otherId);
  return wb;
}

function sheetOf(wb: SheetWorkbook, name: string) {
  const sheet = Object.values(wb.sheets).find((s) => s.name === name);
  if (!sheet) throw new Error(`no sheet ${name}`);
  return sheet;
}

function cell(wb: SheetWorkbook, row: number, column: number, sheetName = 'Data') {
  return sheetOf(wb, sheetName).cellData[String(row)]?.[String(column)];
}

describe('sheet structure', () => {
  test('insert rows shifts cells, expands straddled ranges, rewrites cross-sheet refs', () => {
    const { workbook: next } = insertRows(workbook(), { sheetName: 'Data', range: '2:2' });
    expect(cell(next, 0, 0)?.v).toBe(10);
    expect(cell(next, 2, 0)?.v).toBe(30); // was row 2 (index 1)
    expect(cell(next, 3, 0)?.f).toBe('=SUM(A1:A3)'); // expanded
    expect(cell(next, 3, 1)?.f).toBe('=$A$1+Data!B1'); // above insertion, anchors move too when needed
    expect(cell(next, 5, 0)?.f).toBe('=A1');
    expect(cell(next, 0, 0, 'Summary')?.f).toBe('=Data!A4+SUM(Data!A1:A3)');
    expect(next.definedNames[0]?.refersTo).toBe('Data!$A$4');
    expect(sheetOf(next, 'Data').conditionalFormats[0]?.range.endRow).toBe(3);
    expect(sheetOf(next, 'Data').dataValidations[0]?.range.startRow).toBe(2);
    expect(sheetOf(next, 'Data').autoFilter?.range.endRow).toBe(3);
    expect(sheetOf(next, 'Data').mergeData[0]?.endRow).toBe(2);
  });

  test('insert at a range first row shifts the whole range', () => {
    const { workbook: next } = insertRows(workbook(), { sheetName: 'Data', range: '1:1' });
    expect(cell(next, 3, 0)?.f).toBe('=SUM(A2:A3)');
    expect(cell(next, 0, 0, 'Summary')?.f).toBe('=Data!A4+SUM(Data!A2:A3)');
  });

  test('delete rows shrinks ranges, #REF! for deleted cells, shifts back', () => {
    const { workbook: next } = deleteRows(workbook(), { sheetName: 'Data', range: '2:2' });
    expect(cell(next, 1, 0)?.f).toBe('=SUM(A1:A1)');
    expect(cell(next, 3, 0)?.f).toBe('=A1');
    expect(cell(next, 0, 0, 'Summary')?.f).toBe('=Data!A2+SUM(Data!A1:A1)');
    const gone = deleteRows(workbook(), { sheetName: 'Data', range: '1:3' }).workbook;
    expect(cell(gone, 0, 0, 'Summary')?.f).toBe('=#REF!+SUM(#REF!)');
    expect(gone.definedNames[0]?.refersTo).toBe('#REF!');
  });

  test('insert/delete columns adjust whole-column refs and filter criteria', () => {
    const wb = workbook();
    (cell(wb, 4, 0) as { f: string }).f = '=SUM(B:B)+SUM(1:1)';
    const { workbook: next } = insertColumns(wb, { sheetName: 'Data', range: 'B:B' });
    expect(cell(next, 4, 0)?.f).toBe('=SUM(C:C)+SUM(1:1)');
    expect(cell(next, 0, 2)?.v).toBe(20);
    expect(sheetOf(next, 'Data').autoFilter?.criteria[0]?.column).toBe(2);
    const deleted = deleteColumns(workbook(), { sheetName: 'Data', range: 'A:A' }).workbook;
    expect(cell(deleted, 2, 0)?.f).toBe('=#REF!+Data!A1');
  });

  test('insert/delete cells shift only the affected band', () => {
    const { workbook: next } = insertCells(workbook(), {
      sheetName: 'Data',
      range: 'A2',
      shift: 'right',
    });
    expect(cell(next, 1, 0)).toBeUndefined();
    expect(cell(next, 1, 1)?.v).toBe(30);
    expect(cell(next, 0, 1)?.v).toBe(20); // other rows untouched
    const down = insertCells(workbook(), {
      sheetName: 'Data',
      range: 'A1:B1',
      shift: 'down',
    }).workbook;
    expect(cell(down, 0, 0)).toBeUndefined();
    expect(cell(down, 1, 0)?.v).toBe(10);
    const left = deleteCells(workbook(), {
      sheetName: 'Data',
      range: 'A1',
      shift: 'left',
    }).workbook;
    expect(cell(left, 0, 0)?.v).toBe(20);
    const up = deleteCells(workbook(), { sheetName: 'Data', range: 'A1:B1', shift: 'up' }).workbook;
    expect(cell(up, 0, 0)?.v).toBe(30);
  });

  test('clear modes: all, formats, contents', () => {
    const wb = workbook();
    (cell(wb, 0, 0) as { s: unknown }).s = { bg: { rgb: 'FFFF0000' } };
    const formats = clearRange(wb, { sheetName: 'Data', range: 'A1', mode: 'formats' }).workbook;
    expect(cell(formats, 0, 0)?.v).toBe(10);
    expect(cell(formats, 0, 0)?.s).toBeUndefined();
    const contents = clearRange(wb, { sheetName: 'Data', range: 'A3', mode: 'contents' }).workbook;
    expect(cell(contents, 2, 0)).toBeUndefined();
    const all = clearRange(wb, { sheetName: 'Data', range: 'A1:B2', mode: 'all' }).workbook;
    expect(cell(all, 0, 0)).toBeUndefined();
    expect(cell(all, 1, 1)).toBeUndefined();
    expect(cell(all, 2, 0)?.v).toBe(60);
  });

  test('row height / column width set + AutoFit, hide/show', () => {
    const sized = setColumnWidth(workbook(), {
      sheetName: 'Data',
      range: 'B:B',
      width: 20,
    }).workbook;
    expect(sheetOf(sized, 'Data').columnData['1']?.w).toBe(140);
    const fitted = setColumnWidth(workbook(), { sheetName: 'Data', range: 'B:B' }).workbook;
    // Longest B text is 22 chars -> 24 units -> 168px.
    expect(sheetOf(fitted, 'Data').columnData['1']?.w).toBe(168);
    const height = setRowHeight(workbook(), {
      sheetName: 'Data',
      range: '1:1',
      height: 30,
    }).workbook;
    expect(sheetOf(height, 'Data').rowData['0']?.h).toBe(40);
    const autoHeight = setRowHeight(workbook(), { sheetName: 'Data', range: '2:2' }).workbook;
    expect(sheetOf(autoHeight, 'Data').rowData['1']?.h).toBeGreaterThan(20);
    const hidden = setHidden(workbook(), {
      sheetName: 'Data',
      range: '2:3',
      axis: 'rows',
      hidden: true,
    }).workbook;
    expect(sheetOf(hidden, 'Data').rowData['1']?.hd).toBe(1);
    const shown = setHidden(hidden, {
      sheetName: 'Data',
      range: '2:3',
      axis: 'rows',
      hidden: false,
    }).workbook;
    expect(sheetOf(shown, 'Data').rowData['1']?.hd).toBe(0);
  });

  test('sheet insert/rename/move/copy/tab colour/visibility', () => {
    const inserted = insertSheet(workbook(), { position: 'before', sheetName: 'Summary' });
    expect(inserted.sheetName).toBe('Sheet');
    expect(inserted.workbook.sheetOrder).toHaveLength(3);
    expect(sheetOf(inserted.workbook, 'Sheet')).toBeDefined();

    const renamed = renameSheet(workbook(), { sheetName: 'Data', newName: 'My Data' }).workbook;
    expect(cell(renamed, 0, 0, 'Summary')?.f).toBe("='My Data'!A3+SUM('My Data'!A1:A2)");
    expect(renamed.definedNames[0]?.refersTo).toBe("'My Data'!$A$3");
    expect(() => renameSheet(workbook(), { sheetName: 'Data', newName: 'Summary' })).toThrow();
    expect(() => renameSheet(workbook(), { sheetName: 'Data', newName: 'Bad/Name' })).toThrow();
    expect(() => renameSheet(workbook(), { sheetName: 'Data', newName: 'x'.repeat(32) })).toThrow();

    const moved = moveSheet(workbook(), { sheetName: 'Summary', toIndex: 0 }).workbook;
    expect(moved.sheetOrder[0]).toBe('sheet-other');

    const copied = copySheet(workbook(), { sheetName: 'Data' });
    expect(copied.sheetName).toBe('Data (2)');
    expect(cell(copied.workbook, 2, 1, 'Data (2)')?.f).toBe("=$A$1+'Data (2)'!B1");

    const coloured = setSheetTabColor(workbook(), { sheetName: 'Data', color: '#ff0000' }).workbook;
    expect(sheetOf(coloured, 'Data').tabColor).toBe('#ff0000');
    expect(() => setSheetTabColor(workbook(), { sheetName: 'Data', color: 'red' })).toThrow();

    const veryHidden = setSheetHidden(workbook(), {
      sheetName: 'Summary',
      state: 'veryHidden',
    }).workbook;
    expect(sheetOf(veryHidden, 'Summary').hidden).toBe(2);
    expect(() => setSheetHidden(veryHidden, { sheetName: 'Data', state: 'hidden' })).toThrow();
  });

  test('delete sheet #REF!s references and guards the last sheet', () => {
    const { workbook: next } = deleteSheet(workbook(), { sheetName: 'Data' });
    expect(next.sheetOrder).toHaveLength(1);
    expect(cell(next, 0, 0, 'Summary')?.f).toBe('=#REF!+SUM(#REF!)');
    expect(() => deleteSheet(next, { sheetName: 'Summary' })).toThrow();
  });
});
