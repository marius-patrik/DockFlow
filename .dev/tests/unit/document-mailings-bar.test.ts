import { describe, expect, test } from 'bun:test';
import {
  applyMailingsBarEdit,
  findRecipient,
} from '@dockflow/plugin-document/functions/mailings-bar';
import { parseRecipientText, runMerge } from '../../../packages/client/src/lib/document/mailings';

const table = parseRecipientText(
  [
    'FirstName,LastName,City',
    'Ján,Novák,Bratislava',
    'Eva,Horváthová,Košice',
    'Peter,Novák,Bratislava',
    'Ján,Novák,Bratislava',
    'Anna,Kováčová,',
  ].join('\n'),
);

describe('document mailings bar wiring', () => {
  test('sort + AND/OR filter + duplicate exclusion reach the merged output', () => {
    const result = applyMailingsBarEdit(table, {
      sortField: 'FirstName',
      sortDescending: false,
      conditions: [
        { field: 'City', operator: 'equals', value: 'Bratislava' },
        { field: 'FirstName', operator: 'equals', value: 'Eva', join: 'or' },
      ],
      excludeDuplicates: true,
    });
    expect(result.view).toEqual([1, 0, 3, 2]);
    expect(result.filteredOut).toEqual([4]);
    expect(result.excludedDuplicates).toEqual([3]);
    expect(result.table.records.map((r) => r.FirstName)).toEqual([
      'Anna',
      'Eva',
      'Ján',
      'Ján',
      'Peter',
    ]);
    expect(result.table.included).toEqual([false, true, true, false, true]);
    const merged = runMerge('Hi «FirstName»', result.table);
    expect(merged.documents.map((d) => d.text)).toEqual(['Hi Eva', 'Hi Ján', 'Hi Peter']);
  });

  test('incomplete conditions and unknown sort field are ignored, blank counts', () => {
    const identity = applyMailingsBarEdit(table, {
      sortField: 'Nope',
      sortDescending: true,
      conditions: [
        { field: '', operator: 'contains', value: 'x' },
        { field: 'City', operator: 'contains', value: '  ', join: 'and' },
      ],
      excludeDuplicates: false,
    });
    expect(identity.view).toEqual([0, 1, 2, 3, 4]);
    expect(identity.table.included).toEqual([true, true, true, true, true]);

    const blanks = applyMailingsBarEdit(table, {
      sortField: '',
      sortDescending: false,
      conditions: [{ field: 'City', operator: 'blank', value: '' }],
      excludeDuplicates: false,
    });
    expect(blanks.view).toEqual([4]);
    expect(blanks.table.included).toEqual([false, false, false, false, true]);
  });

  test('descending sort reverses the field order', () => {
    const result = applyMailingsBarEdit(table, {
      sortField: 'City',
      sortDescending: true,
      conditions: [],
      excludeDuplicates: false,
    });
    expect(result.table.records.map((r) => r.City)).toEqual([
      'Košice',
      'Bratislava',
      'Bratislava',
      'Bratislava',
      '',
    ]);
  });

  test('find recipient folds diacritics and wraps through matches', () => {
    expect(findRecipient(table, 'novak')).toBe(0);
    expect(findRecipient(table, 'novak', 0)).toBe(2);
    expect(findRecipient(table, 'novak', 3)).toBe(0);
    expect(findRecipient(table, 'horvathova')).toBe(1);
    expect(findRecipient(table, 'kosice')).toBe(1);
    expect(findRecipient(table, 'peter', 4)).toBe(2);
    expect(findRecipient(table, 'nobody')).toBeNull();
    expect(findRecipient(table, '  ')).toBeNull();
  });
});
