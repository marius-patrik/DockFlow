import { describe, expect, test } from 'bun:test';
import { blankWorkbook, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { findInWorkbook } from '../../../packages/client/src/lib/find-in-workbook';
import { goToSpecial } from '../../../packages/client/src/lib/go-to-special';
import { replaceInWorkbook } from '../../../packages/client/src/lib/replace-in-workbook';
import { resolveGoTo } from '../../../packages/client/src/lib/resolve-go-to';

function fixture(): SheetWorkbook {
  const wb = blankWorkbook('Find');
  const sheet = wb.sheets[wb.sheetOrder[0]!]!;
  sheet.name = 'Data';
  sheet.cellData = {
    '0': { '0': { v: 'Apple' }, '1': { v: 10 }, '2': { f: 'SUM(B1:B2)', v: 30 } },
    '1': { '0': { v: 'apple pie' }, '1': { v: 20 }, '2': { v: true } },
    '2': { '0': { v: 'Banana' }, '1': { v: '#DIV/0!' } },
  };
  sheet.conditionalFormats = [
    {
      range: { startRow: 0, startColumn: 1, endRow: 1, endColumn: 1 },
      type: 'cellIs',
      operator: 'greaterThan',
      formulae: ['15'],
      priority: 1,
      style: {},
    },
  ];
  sheet.dataValidations = [
    {
      range: { startRow: 2, startColumn: 0, endRow: 2, endColumn: 0 },
      type: 'list',
      formulae: ['"Apple,Banana"'],
      allowBlank: true,
    },
  ];
  wb.definedNames = [{ name: 'Fruit', refersTo: 'Data!$A$1:$A$3' }];
  return wb;
}

describe('sheet find', () => {
  test('values, case-insensitive default, row order', () => {
    const hits = findInWorkbook(fixture(), { query: 'apple' });
    expect(hits.map((h) => h.ref)).toEqual(['A1', 'A2']);
  });
  test('match case + entire cell', () => {
    expect(findInWorkbook(fixture(), { query: 'apple', matchCase: true })).toHaveLength(1);
    expect(findInWorkbook(fixture(), { query: 'Apple', entireCell: true })).toHaveLength(1);
  });
  test('wildcards with ~ escape', () => {
    expect(findInWorkbook(fixture(), { query: 'a*e' }).map((h) => h.ref)).toEqual(['A1', 'A2']);
    expect(findInWorkbook(fixture(), { query: 'B?nana' })).toHaveLength(1);
    expect(findInWorkbook(fixture(), { query: 'a~*e' })).toHaveLength(0);
  });
  test('look in formulas vs values', () => {
    expect(findInWorkbook(fixture(), { query: 'SUM', lookIn: 'formulas' })[0]!.ref).toBe('C1');
    expect(findInWorkbook(fixture(), { query: 'SUM' })).toHaveLength(0);
    expect(findInWorkbook(fixture(), { query: '30' })[0]!.formula).toBe(true);
  });
  test('search by columns ordering', () => {
    const hits = findInWorkbook(fixture(), { query: '*', searchBy: 'columns' });
    expect(hits.map((h) => h.ref)).toEqual(['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2']);
  });
});

describe('sheet replace', () => {
  test('replace all keeps numeric type', () => {
    const { workbook, replaced } = replaceInWorkbook(fixture(), {
      query: '1',
      replacement: '9',
    });
    expect(replaced).toBe(1);
    expect(workbook.sheets[workbook.sheetOrder[0]!]!.cellData['0']!['1']!.v).toBe(90);
  });
  test('replace in formulas and single cell', () => {
    const { workbook, replaced } = replaceInWorkbook(fixture(), {
      query: 'B1',
      replacement: 'B2',
      lookIn: 'formulas',
    });
    expect(replaced).toBe(1);
    expect(workbook.sheets[workbook.sheetOrder[0]!]!.cellData['0']!['2']!.f).toBe('SUM(B2:B2)');
    const single = replaceInWorkbook(fixture(), {
      query: 'apple',
      replacement: 'pear',
      onlyRef: 'Data!A2',
    });
    expect(single.replaced).toBe(1);
    expect(single.workbook.sheets[single.workbook.sheetOrder[0]!]!.cellData['1']!['0']!.v).toBe(
      'pear pie',
    );
  });
});

describe('sheet go to', () => {
  test('ref, range, sheet-qualified and defined name', () => {
    const wb = fixture();
    expect(resolveGoTo(wb, 'B2')).toMatchObject({ sheet: 'Data', ref: 'B2' });
    expect(resolveGoTo(wb, 'Data!$A$1:$B$2')?.ref).toBe('A1:B2');
    expect(resolveGoTo(wb, 'Fruit')?.ref).toBe('A1:A3');
    expect(resolveGoTo(wb, 'Nope!A1')).toBeNull();
    expect(resolveGoTo(wb, 'hello')).toBeNull();
  });
});

describe('sheet go to special', () => {
  test('constants/formulas with type filters', () => {
    const wb = fixture();
    expect(goToSpecial(wb, { kind: 'constants', types: ['number'] }).refs).toEqual(['B1', 'B2']);
    expect(goToSpecial(wb, { kind: 'constants', types: ['error'] }).refs).toEqual(['B3']);
    expect(goToSpecial(wb, { kind: 'formulas' }).refs).toEqual(['C1']);
  });
  test('blanks, last cell, current region', () => {
    const wb = fixture();
    expect(goToSpecial(wb, { kind: 'blanks' }).refs).toEqual(['C3']);
    expect(goToSpecial(wb, { kind: 'lastCell' }).refs).toEqual(['C3']);
    expect(goToSpecial(wb, { kind: 'currentRegion', ref: 'B2' }).refs).toEqual(['A1:C3']);
  });
  test('row/column differences', () => {
    const wb = fixture();
    expect(goToSpecial(wb, { kind: 'rowDifferences', ref: 'A1' }).refs).toEqual(['B1', 'C1']);
    expect(goToSpecial(wb, { kind: 'columnDifferences', ref: 'B1' }).refs).toEqual(['B2', 'B3']);
  });
  test('precedents and dependents', () => {
    const wb = fixture();
    expect(goToSpecial(wb, { kind: 'precedents', ref: 'C1' }).refs).toEqual(['B1', 'B2']);
    expect(goToSpecial(wb, { kind: 'dependents', ref: 'B1' }).refs).toEqual(['C1']);
  });
  test('conditional formats and data validation coverage', () => {
    const wb = fixture();
    expect(goToSpecial(wb, { kind: 'conditionalFormats' }).refs).toEqual(['B1', 'B2']);
    expect(goToSpecial(wb, { kind: 'dataValidation' }).refs).toEqual(['A3']);
  });
});
