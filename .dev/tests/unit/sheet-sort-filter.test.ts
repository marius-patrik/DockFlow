import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { advancedFilter } from '../../../packages/client/src/lib/advanced-filter';
import { applyFilter } from '../../../packages/client/src/lib/apply-filter';
import { clearFilter } from '../../../packages/client/src/lib/clear-filter';
import { createCustomList } from '../../../packages/client/src/lib/create-custom-list';
import { deleteCustomList } from '../../../packages/client/src/lib/delete-custom-list';
import { filterValues } from '../../../packages/client/src/lib/filter-values';
import { listCustomLists } from '../../../packages/client/src/lib/list-custom-lists';
import { parseCustomListEntries } from '../../../packages/client/src/lib/parse-custom-list-entries';
import { removeDuplicates } from '../../../packages/client/src/lib/remove-duplicates';
import { setAutoFilter } from '../../../packages/client/src/lib/set-auto-filter';
import { sortRange } from '../../../packages/client/src/lib/sort-range';
import { textToColumns } from '../../../packages/client/src/lib/text-to-columns';

function fixture(): SheetWorkbook {
  const wb = blankWorkbook('Data');
  const sheet = wb.sheets[wb.sheetOrder[0]!]!;
  sheet.name = 'Data';
  sheet.cellData = {
    '0': { '0': { v: 'Name' }, '1': { v: 'Score' }, '2': { v: 'Day' } },
    '1': { '0': { v: 'banana' }, '1': { v: 20 }, '2': { v: 'Friday' } },
    '2': { '0': { v: 'Apple' }, '1': { v: 30 }, '2': { v: 'Monday' } },
    '3': { '0': { v: 'apple' }, '1': { v: 10 }, '2': { v: 'Wednesday' } },
    '4': { '1': { v: 5 } },
  };
  return wb;
}

const col = (wb: SheetWorkbook, c: number, rows = 5) => {
  const sheet = wb.sheets[wb.sheetOrder[0]!]!;
  return Array.from({ length: rows }, (_, r) => sheet.cellData[String(r)]?.[String(c)]?.v ?? null);
};

describe('sheet sort', () => {
  test('A→Z with headers, blanks last, whole rows move', () => {
    const { workbook, sorted } = sortRange(fixture(), {
      range: 'A1:C5',
      hasHeaders: true,
      levels: [{ index: 0 }],
    });
    expect(sorted).toBe(4);
    expect(col(workbook, 0)).toEqual(['Name', 'Apple', 'apple', 'banana', null]);
    expect(col(workbook, 1)).toEqual(['Score', 30, 10, 20, 5]);
  });
  test('descending numbers, blanks still last', () => {
    const { workbook } = sortRange(fixture(), {
      range: 'A2:B5',
      levels: [{ index: 1, order: 'desc' }],
    });
    expect(col(workbook, 1)).toEqual(['Score', 30, 20, 10, 5]);
  });
  test('multi-level: name asc then score desc', () => {
    const { workbook } = sortRange(fixture(), {
      range: 'A2:B4',
      levels: [{ index: 0 }, { index: 1, order: 'desc' }],
    });
    expect(col(workbook, 1, 4)).toEqual(['Score', 30, 10, 20]);
  });
  test('custom weekday list', () => {
    const { workbook } = sortRange(fixture(), {
      range: 'A2:C4',
      levels: [{ index: 2, customList: 'weekdays' }],
    });
    expect(col(workbook, 2, 4)).toEqual(['Day', 'Monday', 'Wednesday', 'Friday']);
  });
  test('cell colour sort brings chosen colour first', () => {
    const wb = fixture();
    wb.styles = { red: { bg: { rgb: '#ff0000' } }, blue: { bg: { rgb: '#0000ff' } } };
    const sheet = wb.sheets[wb.sheetOrder[0]!]!;
    (sheet.cellData['1'] as Record<string, object>)['0'] = { v: 'banana', s: 'red' };
    (sheet.cellData['2'] as Record<string, object>)['0'] = { v: 'Apple', s: 'blue' };
    const { workbook } = sortRange(wb, {
      range: 'A2:B3',
      levels: [{ index: 0, sortBy: 'cellColor', color: '#ff0000' }],
    });
    expect(col(workbook, 0, 3)).toEqual(['Name', 'banana', 'Apple']);
  });
  test('left-to-right orientation', () => {
    const wb = blankWorkbook('X');
    const sheet = wb.sheets[wb.sheetOrder[0]!]!;
    sheet.cellData = { '0': { '0': { v: 3 }, '1': { v: 1 }, '2': { v: 2 } } };
    const { workbook } = sortRange(wb, {
      range: 'A1:C1',
      orientation: 'leftToRight',
      levels: [{ index: 0 }],
    });
    const s = workbook.sheets[workbook.sheetOrder[0]!]!;
    expect([0, 1, 2].map((c) => s.cellData['0']?.[String(c)]?.v)).toEqual([1, 2, 3]);
  });
});

describe('sheet custom lists', () => {
  test('create from typed entries, list, sort by it, delete', () => {
    const created = createCustomList(fixture(), 'Priority', 'High, Medium\nLow, high, ');
    expect(created.list).toEqual({ name: 'Priority', entries: ['High', 'Medium', 'Low'] });
    expect(listCustomLists(created.workbook)).toEqual([created.list]);
    const wb = created.workbook;
    const sheet = wb.sheets[wb.sheetOrder[0]!]!;
    sheet.cellData = {
      '0': { '0': { v: 'P' } },
      '1': { '0': { v: 'Low' } },
      '2': { '0': { v: 'High' } },
      '3': { '0': { v: 'Medium' } },
    };
    const { workbook } = sortRange(wb, {
      range: 'A2:A4',
      levels: [{ index: 0, customList: 'Priority' }],
    });
    expect(col(workbook, 0, 4)).toEqual(['P', 'High', 'Medium', 'Low']);
    const deleted = deleteCustomList(workbook, 'priority');
    expect(deleted.deleted).toBe(true);
    expect(listCustomLists(deleted.workbook)).toEqual([]);
    expect(deleteCustomList(deleted.workbook, 'Priority').deleted).toBe(false);
  });
  test('parse + refusals: empty, reserved and duplicate names', () => {
    expect(parseCustomListEntries(' a, B\na ,, c ')).toEqual(['a', 'B', 'c']);
    expect(() => createCustomList(fixture(), ' ', 'x')).toThrow('name is required');
    expect(() => createCustomList(fixture(), 'Weekdays', 'x')).toThrow('built-in');
    expect(() => createCustomList(fixture(), 'X', ' , ')).toThrow('at least one entry');
    const once = createCustomList(fixture(), 'X', 'a,b').workbook;
    expect(() => createCustomList(once, 'x', 'c')).toThrow('already exists');
  });
});

describe('sheet filter', () => {
  test('contains filter hides rows, clear restores', () => {
    const set = setAutoFilter(fixture(), { range: 'A1:C5' }).workbook;
    const { workbook, visible, hidden } = applyFilter(set, {
      criteria: { column: 0, kind: 'contains', value: 'apple' },
    });
    expect(visible).toBe(2);
    expect(hidden).toBe(2);
    const sheet = workbook.sheets[workbook.sheetOrder[0]!]!;
    expect(sheet.rowData['1']?.hd).toBe(1);
    expect(sheet.rowData['2']?.hd).toBeUndefined();
    const cleared = clearFilter(workbook, {}).workbook;
    const s2 = cleared.sheets[cleared.sheetOrder[0]!]!;
    expect(s2.rowData['1']?.hd).toBeUndefined();
  });
  test('top10 and above-average numeric filters', () => {
    const set = setAutoFilter(fixture(), { range: 'A1:C5' }).workbook;
    expect(applyFilter(set, { criteria: { column: 1, kind: 'top10', value: 2 } }).visible).toBe(2);
    expect(applyFilter(set, { criteria: { column: 1, kind: 'aboveAverage' } }).visible).toBe(2);
  });
  test('filter values distinct and ordered', () => {
    const set = setAutoFilter(fixture(), { range: 'A1:C5' }).workbook;
    expect(filterValues(set, { column: 1 }).values).toEqual([5, 10, 20, 30]);
  });
  test('advanced filter OR criteria + copy to + unique', () => {
    const wb = fixture();
    const sheet = wb.sheets[wb.sheetOrder[0]!]!;
    sheet.cellData['6'] = { '0': { v: 'Name' }, '1': { v: 'Score' } };
    sheet.cellData['7'] = { '0': { v: 'apple*' } };
    sheet.cellData['8'] = { '1': { v: '>=20' } };
    const { workbook, matched } = advancedFilter(wb, {
      listRange: 'A1:C4',
      criteriaRange: 'A7:B9',
      copyTo: 'A11',
    });
    expect(matched).toBe(3);
    expect(col(workbook, 0, 15).slice(10)).toEqual(['Name', 'banana', 'Apple', 'apple', null]);
  });
});

describe('sheet data tools', () => {
  test('remove duplicates by column with headers', () => {
    const { removed, remaining } = removeDuplicates(fixture(), {
      range: 'A1:B4',
      columns: [0],
      hasHeaders: true,
    });
    // banana, Apple, apple are distinct case-sensitively as stored keys.
    expect(removed).toBe(0);
    expect(remaining).toBe(3);
    const wb = fixture();
    const sheet = wb.sheets[wb.sheetOrder[0]!]!;
    (sheet.cellData['3'] as Record<string, object>)['0'] = { v: 'Apple' };
    const again = removeDuplicates(wb, { range: 'A1:B4', columns: [0], hasHeaders: true });
    expect(again.removed).toBe(1);
    expect(col(again.workbook, 0, 4)).toEqual(['Name', 'banana', 'Apple', null]);
  });
  test('text to columns delimited with qualifier and coercion', () => {
    const wb = blankWorkbook('X');
    const sheet = wb.sheets[wb.sheetOrder[0]!]!;
    sheet.cellData = {
      '0': { '0': { v: '"a,b",42,TRUE' } },
      '1': { '0': { v: 'x,007,50%' } },
    };
    const { workbook, columns } = textToColumns(wb, {
      range: 'A1:A2',
      delimiters: [','],
      formats: ['general', 'text', 'general'],
    });
    expect(columns).toBe(3);
    expect(col(workbook, 0, 2)).toEqual(['a,b', 'x']);
    expect(col(workbook, 1, 2)).toEqual(['42', '007']);
    expect(col(workbook, 2, 2)).toEqual([true, 0.5]);
  });
  test('text to columns fixed width to destination', () => {
    const wb = blankWorkbook('X');
    const sheet = wb.sheets[wb.sheetOrder[0]!]!;
    sheet.cellData = { '0': { '0': { v: 'AB  123' } } };
    const { workbook } = textToColumns(wb, { range: 'A1', widths: [4], destination: 'C1' });
    const s = workbook.sheets[workbook.sheetOrder[0]!]!;
    expect(s.cellData['0']?.['2']?.v).toBe('AB');
    expect(s.cellData['0']?.['3']?.v).toBe(123);
  });
});
