import { describe, expect, test } from 'bun:test';
import { parseRecipientText, runMerge } from '../../../packages/client/src/lib/document/mailings';
import {
  editRecipients,
  matchesEditFilter,
  sortRecipientsBy,
} from '../../../packages/client/src/lib/document/mailings-edit';

const table = parseRecipientText(
  [
    'FirstName,LastName,City,Age',
    'Ján,Novák,Bratislava,34',
    'Eva,Horváthová,Košice,28',
    'Peter,Novák,Bratislava,41',
    'Anna,Kováčová,,19',
    'Ján,Novák,Bratislava,34',
  ].join('\n'),
);

describe('document mailings edit recipient list', () => {
  test('full Word operator set incl. numeric comparisons', () => {
    const rec = table.records[0]!;
    expect(matchesEditFilter(rec, [{ field: 'Age', operator: 'greater-than', value: '30' }])).toBe(
      true,
    );
    expect(matchesEditFilter(rec, [{ field: 'Age', operator: 'less-or-equal', value: '34' }])).toBe(
      true,
    );
    expect(
      matchesEditFilter(rec, [{ field: 'City', operator: 'not-contains', value: 'kosice' }]),
    ).toBe(true);
    expect(
      matchesEditFilter(rec, [{ field: 'City', operator: 'contains', value: 'BRATISLAVA' }]),
    ).toBe(true);
    expect(matchesEditFilter(table.records[3]!, [{ field: 'City', operator: 'blank' }])).toBe(true);
    expect(matchesEditFilter(rec, [{ field: 'City', operator: 'not-blank' }])).toBe(true);
    expect(
      matchesEditFilter(rec, [{ field: 'LastName', operator: 'not-equals', value: 'Kováčová' }]),
    ).toBe(true);
    // Numeric, not lexical: 9 < 34 even though "9" > "3" lexically.
    expect(
      matchesEditFilter({ Age: '9' }, [{ field: 'Age', operator: 'less-than', value: '34' }]),
    ).toBe(true);
  });

  test('conditions join left-to-right with AND/OR', () => {
    const result = editRecipients(table, {
      conditions: [
        { field: 'City', operator: 'equals', value: 'Bratislava' },
        { field: 'Age', operator: 'greater-or-equal', value: '41', join: 'and' },
        { field: 'FirstName', operator: 'equals', value: 'Eva', join: 'or' },
      ],
    });
    expect(result.view).toEqual([1, 2]);
    expect(result.filteredOut).toEqual([0, 3, 4]);
  });

  test('multi-key sort is stable and capped at three keys', () => {
    expect(
      sortRecipientsBy(table, [{ field: 'LastName' }, { field: 'Age', descending: true }]),
    ).toEqual([1, 3, 2, 0, 4]);
  });

  test('applied edit reorders, unchecks filtered + later duplicates, merge follows', () => {
    const result = editRecipients(table, {
      conditions: [{ field: 'City', operator: 'not-blank' }],
      sort: [{ field: 'Age' }],
      excludeDuplicates: true,
    });
    expect(result.duplicates).toEqual([[0, 4]]);
    expect(result.excludedDuplicates).toEqual([4]);
    expect(result.table.records.map((r) => r.FirstName)).toEqual([
      'Anna',
      'Eva',
      'Ján',
      'Ján',
      'Peter',
    ]);
    expect(result.table.included).toEqual([false, true, true, false, true]);
    const merged = runMerge('Hi «FirstName» ({{Age}})', result.table);
    expect(merged.documents.map((d) => d.text)).toEqual([
      'Hi Eva (28)',
      'Hi Ján (34)',
      'Hi Peter (41)',
    ]);
  });

  test('unknown fields are ignored, empty edit is identity', () => {
    const result = editRecipients(table, {
      conditions: [{ field: 'Nope', operator: 'equals', value: 'x' }],
      sort: [{ field: 'Nope' }],
    });
    expect(result.view).toEqual([0, 1, 2, 3, 4]);
    expect(result.table.included).toEqual([true, true, true, true, true]);
  });
});
