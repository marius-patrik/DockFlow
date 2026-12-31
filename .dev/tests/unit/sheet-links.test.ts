import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { detectHyperlinks } from '../../../packages/client/src/lib/detect-hyperlinks';
import { insertSymbol } from '../../../packages/client/src/lib/insert-symbol';
import { listHyperlinks } from '../../../packages/client/src/lib/list-hyperlinks';
import { removeHyperlinks } from '../../../packages/client/src/lib/remove-hyperlinks';
import { resolveHyperlink } from '../../../packages/client/src/lib/resolve-hyperlink';
import { searchSymbols } from '../../../packages/client/src/lib/search-symbols';
import { setHyperlink } from '../../../packages/client/src/lib/set-hyperlink';

function workbook(): SheetWorkbook {
  const wb = blankWorkbook('Links');
  const sheet = wb.sheets[wb.sheetOrder[0] as string];
  if (!sheet) throw new Error('no sheet');
  sheet.name = 'Data';
  sheet.cellData = {
    '0': { '0': { v: 'Site', t: 1 }, '1': { v: 'https://example.com/docs', t: 1 } },
    '1': { '0': { v: 'Mail', t: 1 }, '1': { v: 'user@example.com', t: 1 } },
    '2': {
      '0': {
        v: '=HYPERLINK("https://example.org","Org")',
        f: '=HYPERLINK("https://example.org","Org")',
      },
    },
  };
  const second = structuredClone(sheet);
  second.id = 'sheet-2';
  second.name = 'My Sheet';
  second.cellData = { '0': { '0': { v: 'target', t: 1 } } };
  second.hyperlinks = [];
  wb.sheets['sheet-2'] = second;
  wb.sheetOrder.push('sheet-2');
  wb.definedNames = [{ name: 'HomeCell', refersTo: 'Data!$A$1' }];
  return wb;
}

const sheetOf = (wb: SheetWorkbook) =>
  wb.sheets[wb.sheetOrder[0] as string] as NonNullable<SheetWorkbook['sheets'][string]>;

describe('sheet links', () => {
  test('web link with display, tooltip and hyperlink style', () => {
    const { workbook: wb, link } = setHyperlink(workbook(), {
      range: 'A1',
      target: 'www.example.com',
      display: 'Example',
      tooltip: 'Open example',
    });
    expect(link).toMatchObject({
      kind: 'web',
      target: 'https://www.example.com',
      display: 'Example',
      tooltip: 'Open example',
      ref: 'A1',
      source: 'inserted',
    });
    expect(sheetOf(wb).cellData['0']?.['0']?.v).toBe('Example');
    const style = sheetOf(wb).cellData['0']?.['0']?.s as Record<string, unknown>;
    expect(style.cl).toEqual({ rgb: '#0563c1' });
    expect(resolveHyperlink(wb, { cell: 'A1' }).action).toEqual({
      type: 'openUrl',
      url: 'https://www.example.com',
    });
  });

  test('email link with subject resolves to mail action', () => {
    const { workbook: wb } = setHyperlink(workbook(), {
      range: 'B2',
      kind: 'email',
      target: 'user@example.com',
      subject: 'Hello world',
    });
    expect(resolveHyperlink(wb, { cell: 'B2' }).action).toEqual({
      type: 'email',
      address: 'user@example.com',
      subject: 'Hello world',
    });
  });

  test('place links: quoted sheet, bare ref and defined name', () => {
    let wb = setHyperlink(workbook(), { range: 'A1', target: "'My Sheet'!B3" }).workbook;
    expect(resolveHyperlink(wb, { cell: 'A1' }).action).toEqual({
      type: 'place',
      sheet: 'My Sheet',
      ref: 'B3',
    });
    wb = setHyperlink(wb, { range: 'A2', target: 'HomeCell' }).workbook;
    expect(resolveHyperlink(wb, { cell: 'A2' }).action).toEqual({
      type: 'place',
      sheet: 'Data',
      ref: 'A1',
    });
    expect(() => setHyperlink(wb, { range: 'A3', target: 'Nope!A1' })).toThrow(
      'Hyperlink place not found',
    );
  });

  test('file, external-workbook and new-document links', () => {
    let wb = setHyperlink(workbook(), {
      range: 'A1',
      kind: 'file',
      target: 'reports/q1.xlsx#Summary!B2',
    }).workbook;
    expect(resolveHyperlink(wb, { cell: 'A1' }).action).toEqual({
      type: 'externalWorkbook',
      workbook: 'reports/q1.xlsx',
      sheet: 'Summary',
      ref: 'B2',
    });
    wb = setHyperlink(wb, { range: 'A2', kind: 'file', target: '[Book.xlsx]Sheet1!$C$4' }).workbook;
    expect(resolveHyperlink(wb, { cell: 'A2' }).action).toEqual({
      type: 'externalWorkbook',
      workbook: 'Book.xlsx',
      sheet: 'Sheet1',
      ref: 'C4',
    });
    wb = setHyperlink(wb, { range: 'A3', kind: 'newDocument', target: 'New budget.xlsx' }).workbook;
    expect(resolveHyperlink(wb, { cell: 'A3' }).action).toEqual({
      type: 'newDocument',
      name: 'New budget.xlsx',
    });
  });

  test('dangerous schemes and bad addresses are refused', () => {
    expect(() => setHyperlink(workbook(), { range: 'A1', target: 'javascript:alert(1)' })).toThrow(
      'Refused hyperlink scheme',
    );
    expect(() =>
      setHyperlink(workbook(), { range: 'A1', kind: 'email', target: 'not-an-email' }),
    ).toThrow('Invalid e-mail address');
    expect(() => setHyperlink(workbook(), { range: 'A1', kind: 'web', target: 'example' })).toThrow(
      'Invalid web address',
    );
  });

  test('edit replaces intersecting link; remove keeps text', () => {
    let wb = setHyperlink(workbook(), { range: 'A1:B1', target: 'https://a.example' }).workbook;
    wb = setHyperlink(wb, { range: 'B1', target: 'https://b.example', display: 'B' }).workbook;
    expect(listHyperlinks(wb).links.filter((l) => l.source === 'inserted')).toHaveLength(1);
    const removed = removeHyperlinks(wb, { range: 'B1' });
    expect(removed.removed).toBe(1);
    expect(sheetOf(removed.workbook).cellData['0']?.['1']?.v).toBe('B');
    expect(() => resolveHyperlink(removed.workbook, { cell: 'B1' })).toThrow('No hyperlink');
  });

  test('HYPERLINK formula links list and resolve', () => {
    const links = listHyperlinks(workbook()).links;
    const formula = links.find((l) => l.source === 'formula');
    expect(formula).toMatchObject({ target: 'https://example.org', display: 'Org', ref: 'A3' });
    expect(resolveHyperlink(workbook(), { cell: 'A3' }).action).toEqual({
      type: 'openUrl',
      url: 'https://example.org',
    });
  });

  test('auto-detect turns URL and e-mail cells into links once', () => {
    const detected = detectHyperlinks(workbook());
    expect(detected.created).toBe(2);
    expect(detectHyperlinks(detected.workbook).created).toBe(0);
    expect(resolveHyperlink(detected.workbook, { cell: 'B1' }).action).toEqual({
      type: 'openUrl',
      url: 'https://example.com/docs',
    });
    expect(resolveHyperlink(detected.workbook, { cell: 'B2' }).action).toEqual({
      type: 'email',
      address: 'user@example.com',
    });
  });
});

describe('sheet symbols', () => {
  test('catalogue search by name, subset, char and code', () => {
    expect(searchSymbols({ query: 'copyright' }).symbols[0]?.char).toBe('©');
    expect(searchSymbols({ query: 'U+00A9' }).symbols[0]?.char).toBe('©');
    expect(searchSymbols({ subset: 'emoji' }).symbols.length).toBe(20);
    expect(searchSymbols({ query: '€' }).symbols[0]?.subset).toBe('currency');
    expect(searchSymbols().subsets).toContain('math');
  });

  test('insert appends, replaces and tracks recency', () => {
    let result = insertSymbol(workbook(), { cell: 'A1', symbol: '©' });
    expect(result.value).toBe('Site©');
    result = insertSymbol(result.workbook, { cell: 'A1', symbol: '€' });
    expect(result.recentSymbols).toEqual(['€', '©']);
    result = insertSymbol(result.workbook, { cell: 'A1', symbol: '🚀', mode: 'replace' });
    expect(result.value).toBe('🚀');
    expect(() => insertSymbol(result.workbook, { cell: 'A3', symbol: '©' })).toThrow(
      'formula cell',
    );
  });
});
