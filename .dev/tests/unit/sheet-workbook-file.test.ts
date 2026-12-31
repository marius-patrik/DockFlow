import { describe, expect, test } from 'bun:test';
import { blankWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { checkAccessibility } from '../../../packages/client/src/lib/check-accessibility';
import { checkCompatibility } from '../../../packages/client/src/lib/check-compatibility';
import { inspectWorkbook } from '../../../packages/client/src/lib/inspect-workbook';
import { removePersonalInfo } from '../../../packages/client/src/lib/remove-personal-info';
import { validateCustomProperties } from '../../../packages/client/src/lib/validate-custom-properties';

function fixture() {
  const workbook = blankWorkbook('Budget');
  workbook.properties = { author: 'Ada', company: 'Acme', title: 'Budget 2027' };
  workbook.customProperties = [{ name: 'Department', type: 'text', value: 'Finance' }];
  const sheet = workbook.sheets['sheet-1']!;
  sheet.cellData = {
    '0': { '0': { v: 'Total', t: 1 }, '1': { f: '=XLOOKUP(A1,B:B,C:C)' } },
    '1': { '0': { f: "='[Other.xlsx]Sheet1'!A1" } },
  };
  sheet.mergeData = [{ startRow: 2, startColumn: 0, endRow: 2, endColumn: 1 }];
  sheet.rowData = { '3': { hd: 1 } };
  return workbook;
}

describe('sheet workbook file checks', () => {
  test('inspect finds personal info, hidden rows, external refs', () => {
    const kinds = inspectWorkbook(fixture()).map((f) => f.kind);
    expect(kinds).toContain('personal-info');
    expect(kinds).toContain('hidden-rows');
    expect(kinds).toContain('external-reference');
    expect(kinds).toContain('custom-properties');
  });

  test('removePersonalInfo strips author/company/custom, keeps title', () => {
    const cleaned = removePersonalInfo(fixture());
    expect(cleaned.properties.author).toBeUndefined();
    expect(cleaned.properties.company).toBeUndefined();
    expect(cleaned.properties.title).toBe('Budget 2027');
    expect(cleaned.customProperties).toEqual([]);
  });

  test('accessibility flags default sheet name and merged cells', () => {
    const kinds = checkAccessibility(fixture()).map((f) => f.kind);
    expect(kinds).toContain('default-sheet-name');
    expect(kinds).toContain('merged-cells');
  });

  test('compatibility flags XLOOKUP and custom properties', () => {
    const findings = checkCompatibility(fixture());
    expect(
      findings.some((f) => f.kind === 'modern-function' && f.message.includes('XLOOKUP')),
    ).toBe(true);
    expect(findings.some((f) => f.kind === 'custom-properties')).toBe(true);
  });

  test('validateCustomProperties normalises typed values', () => {
    const result = validateCustomProperties([
      { name: 'Cost', type: 'number', value: '42.5' },
      { name: 'Approved', type: 'boolean', value: 'yes' },
      { name: 'Due', type: 'date', value: '2027-01-15' },
    ]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.properties[0]!.value).toBe(42.5);
      expect(result.properties[1]!.value).toBe(true);
      expect(result.properties[2]!.value).toBe('2027-01-15');
    }
  });

  test('validateCustomProperties rejects duplicates and bad numbers', () => {
    expect(
      validateCustomProperties([
        { name: 'A', type: 'text', value: 'x' },
        { name: 'a', type: 'text', value: 'y' },
      ]).ok,
    ).toBe(false);
    expect(validateCustomProperties([{ name: 'N', type: 'number', value: 'abc' }]).ok).toBe(false);
  });
});
