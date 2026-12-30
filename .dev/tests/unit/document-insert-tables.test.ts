import { describe, expect, test } from 'bun:test';
import { autoFitColumnWidthPx } from '../../../packages/client/src/lib/document/auto-fit-column-width-px';
import { buildEmptyTable } from '../../../packages/client/src/lib/document/build-empty-table';
import { buildQuickTable } from '../../../packages/client/src/lib/document/build-quick-table';
import { buildTableBlock } from '../../../packages/client/src/lib/document/build-table-block';
import { calendarRows } from '../../../packages/client/src/lib/document/calendar-rows';
import { QUICK_TABLES } from '../../../packages/client/src/lib/document/insert-tables';
import { normalizeInsertTableSpec } from '../../../packages/client/src/lib/document/normalize-insert-table-spec';
import { tableBlockToText } from '../../../packages/client/src/lib/document/table-block-to-text';
import { textToTableRows } from '../../../packages/client/src/lib/document/text-to-table-rows';

describe('insert table spec', () => {
  test('defaults and clamps', () => {
    expect(normalizeInsertTableSpec(null)).toEqual({
      columns: 3,
      rows: 3,
      autoFit: 'fixed',
      fixedColumnWidthCm: 2.5,
      rememberDimensions: false,
    });
    const spec = normalizeInsertTableSpec({
      columns: 999,
      rows: 0,
      autoFit: 'window',
      fixedColumnWidthCm: 100,
      rememberDimensions: true,
    });
    expect(spec.columns).toBe(63);
    expect(spec.rows).toBe(1);
    expect(spec.fixedColumnWidthCm).toBe(30);
    expect(spec.rememberDimensions).toBe(true);
  });

  test('autofit widths: fixed, window shares, contents auto', () => {
    expect(autoFitColumnWidthPx(normalizeInsertTableSpec({ fixedColumnWidthCm: 2.54 }))).toBe(96);
    expect(autoFitColumnWidthPx(normalizeInsertTableSpec({ columns: 4, autoFit: 'window' }))).toBe(
      Math.round((16 / 4) * (96 / 2.54)),
    );
    expect(autoFitColumnWidthPx(normalizeInsertTableSpec({ autoFit: 'contents' }))).toBeNull();
  });

  test('empty table has header row and colwidth geometry', () => {
    const table = buildEmptyTable({ columns: 2, rows: 2, autoFit: 'fixed' });
    expect(table.content).toHaveLength(2);
    expect(table.content[0]!.content.map((c) => c.type)).toEqual(['tableHeader', 'tableHeader']);
    expect(table.content[1]!.content[0]!.attrs?.colwidth[0]).toBeGreaterThan(0);
    const contents = buildEmptyTable({ columns: 2, rows: 1, autoFit: 'contents' });
    expect(contents.content[0]!.content[0]!.attrs).toBeUndefined();
  });
});

describe('convert text to table', () => {
  test('tabs, paragraphs, other', () => {
    expect(textToTableRows('a\tb\nc\td', 'tabs')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(textToTableRows('one\n\ntwo', 'paragraphs')).toEqual([['one'], ['two']]);
    expect(textToTableRows('a;b;c', 'other', ';')).toEqual([['a', 'b', 'c']]);
  });

  test('commas are quote-aware and rows pad', () => {
    expect(textToTableRows('name,note\n"Smith, J","said ""hi"""', 'commas')).toEqual([
      ['name', 'note'],
      ['Smith, J', 'said "hi"'],
    ]);
    expect(textToTableRows('a,b,c\nd', 'commas')).toEqual([
      ['a', 'b', 'c'],
      ['d', '', ''],
    ]);
    expect(textToTableRows('  \n', 'tabs')).toEqual([['']]);
  });
});

describe('convert table to text', () => {
  const table = buildTableBlock(
    [
      ['Name', 'Note'],
      ['Smith, J', 'hi'],
    ],
    { headerRow: true },
  );

  test('separators and round-trip', () => {
    expect(tableBlockToText(table, 'tabs')).toBe('Name\tNote\nSmith, J\thi');
    expect(tableBlockToText(table, 'paragraphs')).toBe('Name\nNote\nSmith, J\nhi');
    expect(tableBlockToText(table, 'other', '|')).toBe('Name|Note\nSmith, J|hi');
    const csv = tableBlockToText(table, 'commas');
    expect(csv).toBe('Name,Note\n"Smith, J",hi');
    expect(textToTableRows(csv, 'commas')).toEqual([
      ['Name', 'Note'],
      ['Smith, J', 'hi'],
    ]);
    expect(textToTableRows(tableBlockToText(table, 'tabs'), 'tabs')).toEqual([
      ['Name', 'Note'],
      ['Smith, J', 'hi'],
    ]);
  });
});

describe('quick tables', () => {
  test('calendar grid is Monday-first and complete', () => {
    // 1 Dec 2026 is a Tuesday -> one leading blank, 31 days.
    const rows = calendarRows(2026, 12);
    expect(rows[0]).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(rows[1]!.slice(0, 3)).toEqual(['', '1', '2']);
    const days = rows.slice(1).flat().filter(Boolean);
    expect(days).toHaveLength(31);
    expect(days[30]).toBe('31');
    for (const row of rows) expect(row).toHaveLength(7);
  });

  test('gallery builds headed tables, unknown id falls back', () => {
    expect(QUICK_TABLES.map((q) => q.id)).toContain('calendar');
    for (const quick of QUICK_TABLES) {
      const block = buildQuickTable(quick.id, { year: 2026, month: 12 });
      expect(block.type).toBe('table');
      expect(block.content[0]!.content[0]!.type).toBe('tableHeader');
    }
    expect(buildQuickTable('nope').content[0]!.content).toHaveLength(3);
    const sk = buildQuickTable('calendar', {
      year: 2026,
      month: 12,
      weekdayLabels: ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'],
    });
    expect(tableBlockToText(sk, 'tabs').startsWith('Po\tUt\tSt\tŠt')).toBe(true);
  });
});
