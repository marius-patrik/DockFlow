import { describe, expect, test } from 'bun:test';
import { addressBlock } from '../../../packages/client/src/lib/document/address-block';
import { filterRecipients } from '../../../packages/client/src/lib/document/filter-recipients';
import { findDuplicates } from '../../../packages/client/src/lib/document/find-duplicates';
import { greetingLine } from '../../../packages/client/src/lib/document/greeting-line';
import { labelSheet } from '../../../packages/client/src/lib/document/label-sheet';
import { LABELS } from '../../../packages/client/src/lib/document/mailings';
import { matchFields } from '../../../packages/client/src/lib/document/match-fields';
import { parseRecipientText } from '../../../packages/client/src/lib/document/parse-recipient-text';
import { renderMerge } from '../../../packages/client/src/lib/document/render-merge';
import { runMerge } from '../../../packages/client/src/lib/document/run-merge';
import { sortRecipients } from '../../../packages/client/src/lib/document/sort-recipients';
import { validateRecipients } from '../../../packages/client/src/lib/document/validate-recipients';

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
  test('next record advances mid-document without repeats', () => {
    const table = parseRecipientText(csv);
    const result = runMerge('{{FirstName}}#{{MergeRecord}};{{NextRecord}}{{FirstName}}', table);
    expect(result.documents).toEqual([
      { index: 0, text: 'Ján#1;Eva' },
      { index: 2, text: 'Ján#3;' },
    ]);
    expect(result.skipped).toEqual([]);
    const excluded = { ...table, included: [true, false, true] };
    expect(runMerge('«FirstName»/«Next Record»«FirstName»', excluded).documents).toEqual([
      { index: 0, text: 'Ján/Ján' },
    ]);
  });
  test('next record if advances only on a folded match, skip consumes nothing extra', () => {
    const table = parseRecipientText('FirstName,City\nEva,Košice\nJán,Bratislava\nAnna,Košice');
    const conditional = runMerge('{{FirstName}}{{NextRecordIf City=kosice}}>{{FirstName}}', table);
    expect(conditional.documents.map((d) => d.text)).toEqual(['Eva>Ján', 'Anna>']);
    const stayed = runMerge('{{FirstName}}{{NextRecordIf City=Praha}}>{{FirstName}}', table);
    expect(stayed.documents.map((d) => d.text)).toEqual(['Eva>Eva', 'Ján>Ján', 'Anna>Anna']);
    const skippedFirst = runMerge(
      '{{SkipIf City=Košice}}{{FirstName}};{{NextRecord}}{{FirstName}}',
      table,
    );
    expect(skippedFirst.skipped).toEqual([0]);
    expect(skippedFirst.documents).toEqual([{ index: 1, text: 'Ján;Anna' }]);
  });
  test('labels grid and single', () => {
    const label = LABELS[0]!;
    expect(labelSheet(label, ['a', 'b', 'c', 'd'])[1]?.[0]).toBe('d');
    expect(labelSheet(label, ['x'], { single: { row: 2, column: 3 } })[1]?.[2]).toBe('x');
  });
});
