import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  checkMerge,
  findInPreview,
  mergeTemplateFields,
} from '../../../packages/client/src/lib/document/mailings-check';

const csv =
  'FirstName,City,Email\nJán,Bratislava,jan@example.sk\nEva,,bad-email\nPeter,Košice,peter@example.sk';

describe('document mailings check', () => {
  test('template fields in first-use order, pseudo fields excluded', () => {
    expect(
      mergeTemplateFields(
        '«GreetingLine» {{City}} «FirstName» {{city}} {{#if Region=west}}w{{else}}e{{/if}} #{{MergeRecord}} {{SkipIf City=Košice}}',
      ),
    ).toEqual(['City', 'FirstName', 'Region']);
  });

  test('auto-check reports unknown fields, blank values and validation', () => {
    const table = parseRecipientText(csv);
    table.included[2] = false;
    const report = checkMerge('Hi «FirstName» of {{City}} {{Nickname}}', table);
    expect(report.ok).toBe(false);
    expect(report.checked).toBe(2);
    expect(report.documents.map((document) => document.index)).toEqual([0, 1]);
    expect(report.skipped).toEqual([]);
    expect(report.unknownFields).toEqual(['Nickname']);
    expect(report.issues).toEqual([{ index: 1, problems: ['invalid-email', 'empty-field:City'] }]);
  });

  test('clean merge checks ok and skipped records are not flagged', () => {
    const table = parseRecipientText(csv);
    table.included[1] = false;
    const clean = checkMerge('Hi «FirstName»', table);
    expect(clean.ok).toBe(true);
    expect(clean.checked).toBe(2);
    expect(clean.issues).toEqual([]);

    const skipped = checkMerge(
      '{{SkipIf City=Bratislava}}Hi «FirstName» of {{City}}',
      parseRecipientText(csv),
    );
    expect(skipped.skipped).toEqual([0]);
    expect(skipped.documents.map((document) => document.index)).toEqual([1, 2]);
    expect(skipped.issues).toEqual([{ index: 1, problems: ['invalid-email', 'empty-field:City'] }]);
  });

  test('find in preview wraps and folds diacritics', () => {
    const documents = [
      { index: 5, text: 'Dear Ján Novák,' },
      { index: 9, text: 'Dear Eva Horváthová,' },
    ];
    expect(findInPreview(documents, 'novak')).toEqual({ position: 0, index: 5 });
    expect(findInPreview(documents, 'horvathova', 0)).toEqual({ position: 1, index: 9 });
    expect(findInPreview(documents, 'jan', 1)).toEqual({ position: 0, index: 5 });
    expect(findInPreview(documents, 'peter')).toBeNull();
    expect(findInPreview(documents, '  ')).toBeNull();
  });
});
