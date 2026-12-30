import { describe, expect, test } from 'bun:test';
import {
  parseRecipientText,
  type RecipientTable,
} from '../../../packages/client/src/lib/document/mailings';
import {
  exportRecipientList,
  mailingsExportCatalogue,
} from '../../../packages/client/src/lib/document/mailings-export';

const table: RecipientTable = {
  fields: ['FirstName', 'LastName', 'City'],
  records: [
    { FirstName: 'Ján', LastName: 'Novák, Jr.', City: 'Bratislava' },
    { FirstName: 'Eva', LastName: 'Horváthová', City: 'Košice' },
    { FirstName: 'Excluded', LastName: 'Person', City: 'Praha' },
  ],
  included: [true, true, false],
};

describe('document mailings recipient-list export', () => {
  test('CSV with header, quoting, CRLF; excluded omitted and reported', () => {
    const result = exportRecipientList(table);
    expect(result.ok).toBe(true);
    expect(result.extension).toBe('csv');
    expect(result.mimeType).toBe('text/csv');
    expect(result.columns).toEqual(['FirstName', 'LastName', 'City']);
    expect(result.rows).toBe(2);
    expect(result.text).toBe(
      'FirstName,LastName,City\r\nJán,"Novák, Jr.",Bratislava\r\nEva,Horváthová,Košice\r\n',
    );
    expect(result.issues.map((i) => i.code)).toEqual(['excluded-omitted']);
  });

  test('round-trips through parseRecipientText, incl quotes/newlines/diacritics', () => {
    const tricky: RecipientTable = {
      fields: ['Name', 'Note'],
      records: [
        { Name: 'Žluťoučký', Note: 'said "hi", then\nleft' },
        { Name: 'Plain', Note: 'semi;colon\ttab' },
      ],
      included: [true, true],
    };
    const exported = exportRecipientList(tricky, { formulaGuard: false });
    expect(exported.ok).toBe(true);
    const reopened = parseRecipientText(exported.text);
    expect(reopened.fields).toEqual(tricky.fields);
    expect(reopened.records).toEqual(tricky.records);
  });

  test('TSV and semicolon dialects, LF endings, quote-all', () => {
    const tsv = exportRecipientList(table, { delimiter: '\t', lineEnding: '\n' });
    expect(tsv.extension).toBe('tsv');
    expect(tsv.mimeType).toBe('text/tab-separated-values');
    expect(tsv.text.split('\n')[0]).toBe('FirstName\tLastName\tCity');
    expect(parseRecipientText(tsv.text).records[0]?.LastName).toBe('Novák, Jr.');

    const semi = exportRecipientList(table, { delimiter: ';', quoteAll: true });
    expect(semi.text.split('\r\n')[1]).toBe('"Ján";"Novák, Jr.";"Bratislava"');
  });

  test('includeExcluded + included column preserves the choice', () => {
    const result = exportRecipientList(table, {
      includeExcluded: true,
      includedColumn: 'Included',
    });
    expect(result.rows).toBe(3);
    expect(result.columns).toEqual(['FirstName', 'LastName', 'City', 'Included']);
    expect(result.text).toContain('Excluded,Person,Praha,No\r\n');
    expect(result.issues).toEqual([]);
    const reopened = parseRecipientText(result.text);
    expect(reopened.records.map((r) => r.Included)).toEqual(['Yes', 'Yes', 'No']);
  });

  test('formula guard prefixes and reports; off gives exact values', () => {
    const hostile: RecipientTable = {
      fields: ['Name', 'Note'],
      records: [{ Name: '=HYPERLINK("x")', Note: ' @SUM(A1:A9)' }],
      included: [true],
    };
    const guarded = exportRecipientList(hostile);
    expect(guarded.guardedCells).toBe(2);
    expect(guarded.issues.map((i) => i.code)).toEqual(['formula-guarded', 'formula-guarded']);
    expect(guarded.text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(guarded.text).toContain(`' @SUM(A1:A9)`);

    const exact = exportRecipientList(hostile, { formulaGuard: false });
    expect(exact.guardedCells).toBe(0);
    // Cell padding is trimmed on reopen, as for any imported list.
    expect(parseRecipientText(exact.text).records).toEqual([
      { Name: '=HYPERLINK("x")', Note: '@SUM(A1:A9)' },
    ]);
  });

  test('refuses no fields, duplicate fields, bad delimiter, column collision', () => {
    const empty = exportRecipientList({ fields: [], records: [], included: [] });
    expect(empty.ok).toBe(false);
    expect(empty.text).toBe('');
    expect(empty.issues.map((i) => i.code)).toEqual(['no-fields']);

    const dup = exportRecipientList({
      fields: ['City', ' city '],
      records: [{ City: 'Praha', ' city ': 'Brno' }],
      included: [true],
    });
    expect(dup.ok).toBe(false);
    expect(dup.issues.map((i) => i.code)).toEqual(['duplicate-field']);

    const bad = exportRecipientList(table, {
      delimiter: '|' as never,
    });
    expect(bad.ok).toBe(false);
    expect(bad.issues.map((i) => i.code)).toEqual(['unknown-delimiter']);

    const collision = exportRecipientList(table, { includedColumn: 'city' });
    expect(collision.ok).toBe(false);
    expect(collision.issues.map((i) => i.code)).toEqual(['included-column-collision']);
  });

  test('entirely empty record is named; included column keeps it reopenable', () => {
    const withBlank: RecipientTable = {
      fields: ['Name', 'City'],
      records: [
        { Name: 'Eva', City: 'Košice' },
        { Name: '', City: '' },
      ],
      included: [true, true],
    };
    const plain = exportRecipientList(withBlank);
    expect(plain.issues.map((i) => i.code)).toEqual(['empty-record']);
    expect(plain.issues[0]?.index).toBe(1);

    const kept = exportRecipientList(withBlank, { includedColumn: 'Included' });
    expect(kept.issues).toEqual([]);
    expect(parseRecipientText(kept.text).records).toHaveLength(2);
  });

  test('property: seeded random tables round-trip exactly (guard off)', () => {
    let seed = 43_18;
    const rand = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed / 2_147_483_648;
    };
    const alphabet = 'abcXYZ019 ,"\náé—';
    const cell = () => {
      const length = Math.floor(rand() * 12);
      let value = '';
      for (let i = 0; i < length; i++) value += alphabet[Math.floor(rand() * alphabet.length)];
      return value.trim() === value && value ? value : `x${value.trim()}y`;
    };
    for (let trial = 0; trial < 40; trial++) {
      const fields = ['A', 'B', 'C'];
      const records = Array.from({ length: 1 + Math.floor(rand() * 6) }, () =>
        Object.fromEntries(fields.map((f) => [f, cell()])),
      );
      const source: RecipientTable = {
        fields,
        records,
        included: records.map(() => true),
      };
      const exported = exportRecipientList(source, { formulaGuard: false });
      expect(exported.ok).toBe(true);
      const reopened = parseRecipientText(exported.text);
      expect(reopened.fields).toEqual(fields);
      expect(reopened.records).toEqual(records);
    }
  });

  test('catalogue names dialects and defaults', () => {
    const catalogue = mailingsExportCatalogue();
    expect(catalogue.delimiters).toEqual([',', ';', '\t']);
    expect(catalogue.extensions['\t']).toBe('tsv');
    expect(catalogue.defaults.formulaGuard).toBe(true);
  });
});
