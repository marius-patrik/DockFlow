import { describe, expect, test } from 'bun:test';
import { blankWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { addConditionalFormat } from '../../../packages/client/src/lib/add-conditional-format';
import { addDataValidation } from '../../../packages/client/src/lib/add-data-validation';
import { clearConditionalFormats } from '../../../packages/client/src/lib/clear-conditional-formats';
import { createNamesFromTopRow } from '../../../packages/client/src/lib/create-names-from-top-row';
import { formatA1Range } from '../../../packages/client/src/lib/format-a1-range';
import { parseA1Range } from '../../../packages/client/src/lib/parse-a1-range';
import { removeDefinedName } from '../../../packages/client/src/lib/remove-defined-name';
import { upsertDefinedName } from '../../../packages/client/src/lib/upsert-defined-name';

describe('sheet A1 ranges', () => {
  test('parses cells, ranges, whole columns/rows, rejects junk', () => {
    expect(parseA1Range('B2')).toEqual({ startRow: 1, startColumn: 1, endRow: 1, endColumn: 1 });
    expect(parseA1Range('$d$9:b2')).toEqual({
      startRow: 1,
      startColumn: 1,
      endRow: 8,
      endColumn: 3,
    });
    expect(parseA1Range('B:B')?.endRow).toBe(1_048_575);
    expect(parseA1Range('2:2')?.endColumn).toBe(16_383);
    expect(parseA1Range('nope!')).toBeNull();
    expect(parseA1Range('A0')).toBeNull();
    expect(formatA1Range({ startRow: 0, startColumn: 0, endRow: 9, endColumn: 2 })).toBe('A1:C10');
  });
});

describe('sheet rule edits', () => {
  test('defined names validate, replace same scope, keep sheet scope separate', () => {
    const wb = blankWorkbook();
    expect(upsertDefinedName(wb, { name: 'A1', refersTo: 'Sheet1!A1' })).toBeNull();
    const one = upsertDefinedName(wb, { name: 'Sales', refersTo: 'Sheet1!A1:A9' });
    const two = upsertDefinedName(one!, { name: 'sales', refersTo: 'Sheet1!B1:B9' });
    expect(two!.definedNames).toHaveLength(1);
    const scoped = upsertDefinedName(two!, {
      name: 'Sales',
      refersTo: 'Sheet1!C1',
      scopeSheetId: 'sheet-1',
    });
    expect(scoped!.definedNames).toHaveLength(2);
    expect(removeDefinedName(scoped!, 'sales').definedNames).toHaveLength(1);
    expect(removeDefinedName(scoped!, 'Sales', 'sheet-1').definedNames).toHaveLength(1);
  });

  test('create names from top row sanitises labels', () => {
    const wb = blankWorkbook();
    const sheet = wb.sheets['sheet-1']!;
    sheet.cellData = {
      '0': { '0': { v: 'Unit Price' }, '1': { v: 'Qty' }, '2': { v: 42 } },
    };
    const { workbook, created } = createNamesFromTopRow(wb, 'sheet-1', {
      startRow: 0,
      startColumn: 0,
      endRow: 9,
      endColumn: 2,
    });
    expect(created).toEqual(['Unit_Price', 'Qty']);
    expect(workbook.definedNames[0]?.refersTo).toBe("'Sheet1'!A2:A10");
  });

  test('conditional formats get rising priority and clear; validations append', () => {
    let wb = blankWorkbook();
    const range = parseA1Range('A1:A10')!;
    wb = addConditionalFormat(wb, 'sheet-1', {
      range,
      type: 'cellIs',
      operator: 'greaterThan',
      formulae: ['5'],
      priority: 1,
      style: {},
    });
    wb = addConditionalFormat(wb, 'sheet-1', {
      range,
      type: 'duplicate',
      formulae: [],
      priority: 1,
      style: {},
    });
    expect(wb.sheets['sheet-1']!.conditionalFormats.map((r) => r.priority)).toEqual([1, 2]);
    wb = addDataValidation(wb, 'sheet-1', {
      range,
      type: 'list',
      formulae: ['"a,b"'],
      allowBlank: true,
    });
    expect(wb.sheets['sheet-1']!.dataValidations).toHaveLength(1);
    wb = clearConditionalFormats(wb, 'sheet-1');
    expect(wb.sheets['sheet-1']!.conditionalFormats).toHaveLength(0);
  });
});
