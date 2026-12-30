import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  checkMergeErrors,
  findRecipientInPreview,
  templateMergeFields,
} from '../../../packages/client/src/lib/document/mailings-check';

const csv =
  'FirstName,LastName,City,Email\nJán,Novák,Bratislava,jan@example.sk\nEva,Horváthová,Košice,bad-email\nJán,Novák,Bratislava,jan@example.sk\n,Prázdny,,empty@example.sk';

describe('document mailings check', () => {
  test('template fields in first-use order, builtins excluded', () => {
    expect(
      templateMergeFields(
        '«GreetingLine» {{City}} «FirstName» {{#if City=Košice}}east{{else}}west{{/if}} {{MergeRecord}} «AddressBlock» {{City}}',
      ),
    ).toEqual(['City', 'FirstName']);
    expect(templateMergeFields('{{SkipIf City=Košice}}Hi «FirstName»')).toEqual([
      'City',
      'FirstName',
    ]);
  });

  test('auto-check reports unknown, empty, invalid and duplicate with simulation', () => {
    const table = parseRecipientText(csv);
    const report = checkMergeErrors('Dear «FirstName» in {{City}} ({{Nickname}})', table);
    expect(report.ok).toBe(false);
    expect(report.unknownFields).toEqual(['Nickname']);
    expect(report.issues).toContainEqual({ index: null, code: 'unknown-field', field: 'Nickname' });
    expect(report.issues).toContainEqual({ index: 3, code: 'empty-field', field: 'FirstName' });
    expect(report.issues).toContainEqual({ index: 3, code: 'empty-field', field: 'City' });
    expect(report.issues).toContainEqual({ index: 1, code: 'invalid-email' });
    expect(report.issues).toContainEqual({ index: 2, code: 'duplicate-recipient', duplicateOf: 0 });
    expect(report.simulated).toEqual({ documents: 4, skipped: 0, included: 4 });
  });

  test('clean merge checks ok and simulation honours SkipIf and exclusion', () => {
    const table = parseRecipientText('FirstName,City\nJán,Bratislava\nEva,Košice\nPeter,Žilina');
    table.included[2] = false;
    const report = checkMergeErrors('{{SkipIf City=Košice}}Hi «FirstName»', table);
    expect(report).toMatchObject({ ok: true, issues: [], unknownFields: [] });
    expect(report.simulated).toEqual({ documents: 1, skipped: 1, included: 2 });
  });

  test('find recipient in preview wraps next and previous, folds diacritics', () => {
    const table = parseRecipientText(csv);
    expect(findRecipientInPreview(table, 'novak')).toEqual({ matches: [0, 2], index: 0 });
    expect(findRecipientInPreview(table, 'NOVÁK', { from: 0 })).toEqual({
      matches: [0, 2],
      index: 2,
    });
    expect(findRecipientInPreview(table, 'novak', { from: 2 })).toEqual({
      matches: [0, 2],
      index: 0,
    });
    expect(findRecipientInPreview(table, 'kosice', { from: 0, direction: 'previous' })).toEqual({
      matches: [1],
      index: 1,
    });
    expect(findRecipientInPreview(table, 'example.sk', { from: 3, direction: 'previous' })).toEqual(
      { matches: [0, 2, 3], index: 2 },
    );
  });
});
