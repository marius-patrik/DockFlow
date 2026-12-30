import { describe, expect, test } from 'bun:test';
import { applyRecipientSourceSelection } from '../../../packages/client/src/lib/document/mailings-select';

describe('document mailings select recipients', () => {
  test('type a new list gives canonical fields and one blank record', () => {
    const outcome = applyRecipientSourceSelection({ kind: 'new-list' });
    expect(outcome.plan.route).toBe('type-new');
    expect(outcome.issues).toEqual([]);
    expect(outcome.table?.fields).toContain('FirstName');
    expect(outcome.table?.fields).toContain('Email');
    expect(outcome.table?.records).toHaveLength(1);
    expect(outcome.table?.included).toEqual([true]);
  });

  test('existing CSV/TSV list parses into a table', () => {
    const outcome = applyRecipientSourceSelection({
      kind: 'existing-list',
      fileName: 'people.csv',
      text: 'FirstName,City\nJán,Bratislava\nEva,Košice',
    });
    expect(outcome.plan).toMatchObject({ format: 'csv', route: 'parse-text' });
    expect(outcome.issues).toEqual([]);
    expect(outcome.table?.records.map((r) => r.FirstName)).toEqual(['Ján', 'Eva']);
  });

  test('existing list with no records loads with a named warning', () => {
    const outcome = applyRecipientSourceSelection({
      kind: 'existing-list',
      fileName: 'people.tsv',
      text: 'FirstName\tCity',
    });
    expect(outcome.table?.records).toEqual([]);
    expect(outcome.issues).toEqual(['empty-recipient-list']);
  });

  test('Excel and Access lists refuse by name as server-convert', () => {
    for (const fileName of ['people.xlsx', 'people.accdb']) {
      const outcome = applyRecipientSourceSelection({ kind: 'existing-list', fileName });
      expect(outcome.table).toBeNull();
      expect(outcome.plan.route).toBe('server-convert');
      expect(outcome.issues[0]).toContain('convert on the server');
    }
  });

  test('unknown existing-list format refuses by name', () => {
    const outcome = applyRecipientSourceSelection({
      kind: 'existing-list',
      fileName: 'people.json',
      text: '[]',
    });
    expect(outcome.table).toBeNull();
    expect(outcome.plan.route).toBe('refused');
    expect(outcome.issues[0]).toContain('people.json');
  });

  test('contacts JSON becomes a recipient table', () => {
    const outcome = applyRecipientSourceSelection({
      kind: 'contacts',
      contactsJson: JSON.stringify([
        { givenName: 'Ján', surname: 'Novák', email: 'jan@example.sk', city: 'Bratislava' },
        { displayName: 'Eva Horváthová' },
      ]),
    });
    expect(outcome.plan.route).toBe('contacts');
    expect(outcome.issues).toEqual([]);
    expect(outcome.table?.records[0]).toMatchObject({
      FirstName: 'Ján',
      LastName: 'Novák',
      Email: 'jan@example.sk',
    });
    expect(outcome.table?.records[1]).toMatchObject({ FirstName: 'Eva', LastName: 'Horváthová' });
  });

  test('contacts payload refusals are named', () => {
    expect(
      applyRecipientSourceSelection({ kind: 'contacts', contactsJson: 'not json' }).issues,
    ).toEqual(['invalid-contacts-json']);
    expect(
      applyRecipientSourceSelection({ kind: 'contacts', contactsJson: '{"a":1}' }).issues,
    ).toEqual(['contacts-not-a-list']);
    const empty = applyRecipientSourceSelection({ kind: 'contacts', contactsJson: '[]' });
    expect(empty.table?.records).toEqual([]);
    expect(empty.issues).toEqual(['no-contacts']);
  });
});
