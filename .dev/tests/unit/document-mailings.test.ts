import { describe, expect, test } from 'bun:test';
import {
  addressBlock,
  filterRecipients,
  findDuplicates,
  greetingLine,
  LABELS,
  labelSheet,
  matchFields,
  parseRecipientText,
  renderMerge,
  runMerge,
  sortRecipients,
  validateRecipients,
} from '../../../packages/client/src/lib/document/mailings';

const csv =
  'FirstName,LastName,City,Email\n"Ján","Novák, Jr.",Bratislava,jan@example.sk\nEva,Horváthová,Košice,bad-email\nJán,"Novák, Jr.",Bratislava,jan@example.sk';

describe('document mailings', () => {
  test('parses quoted CSV and matches fields', () => {
    const table = parseRecipientText(csv);
    expect(table.fields).toEqual(['FirstName', 'LastName', 'City', 'Email']);
    expect(table.records[0]?.LastName).toBe('Novák, Jr.');
    expect(matchFields(table.fields).City).toBe('City');
    expect(addressBlock(table.records[0]!, matchFields(table.fields))).toContain('Bratislava');
    expect(greetingLine(table.records[0]!, matchFields(table.fields))).toBe('Dear Novák, Jr.,');
  });
  test('filter sort duplicates validate', () => {
    const table = parseRecipientText(csv);
    expect(
      filterRecipients(table, [{ field: 'City', operator: 'equals', value: 'bratislava' }]),
    ).toEqual([0, 2]);
    expect(sortRecipients(table, 'FirstName')[0]).toBe(1);
    expect(findDuplicates(table)).toEqual([[0, 2]]);
    expect(validateRecipients(table)).toEqual([{ index: 1, problems: ['invalid-email'] }]);
  });
  test('merge render rules and skip', () => {
    const table = parseRecipientText(csv);
    expect(
      renderMerge(
        '«GreetingLine» {{City}} {{#if City=Košice}}east{{else}}west{{/if}}',
        table.records[1]!,
      ),
    ).toContain('east');
    const result = runMerge('{{SkipIf City=Košice}}Hi «FirstName» #{{MergeRecord}}', table);
    expect(result.documents).toHaveLength(2);
    expect(result.skipped).toEqual([1]);
  });
  test('labels grid and single', () => {
    const label = LABELS[0]!;
    expect(labelSheet(label, ['a', 'b', 'c', 'd'])[1]?.[0]).toBe('d');
    expect(labelSheet(label, ['x'], { single: { row: 2, column: 3 } })[1]?.[2]).toBe('x');
  });
});
