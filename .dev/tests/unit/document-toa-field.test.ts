import { describe, expect, test } from 'bun:test';
import {
  authorityMarkToTaField,
  normalizeTaField,
  normalizeToaField,
  parseTaField,
  parseTaFields,
  parseToaField,
  serializeTaField,
  serializeToaField,
  taFieldIssues,
  taFieldToAuthorityMark,
  toaFieldIssues,
} from '../../../packages/client/src/lib/document/toa-field';

describe('document TA/TOA field round-trip', () => {
  test('parses TA long/short/category/range/bold/italic', () => {
    const { field, issues } = parseTaField(
      ' TA \\l "Loren v. Mendel, 483 F.2d 247" \\s "Loren" \\c 1 \\r LorenRange \\b \\i ',
    );
    expect(issues).toEqual([]);
    expect(field).toEqual({
      longCitation: 'Loren v. Mendel, 483 F.2d 247',
      shortCitation: 'Loren',
      category: 1,
      rangeBookmark: 'LorenRange',
      boldPage: true,
      italicPage: true,
    });
  });

  test('TA legacy bare citation, braces, lowercase names', () => {
    expect(parseTaField('{ TA "Loren v. Mendel" \\b }').field?.longCitation).toBe(
      'Loren v. Mendel',
    );
    expect(parseTaField('ta \\l "A" \\C 2').field?.category).toBe(2);
  });

  test('TA serialize is canonical and round-trips exactly', () => {
    const instruction = 'TA \\l "A \\"quoted\\" case" \\s "A" \\c 7 \\b';
    const parsed = parseTaField(instruction);
    expect(parsed.issues).toEqual([]);
    expect(serializeTaField(parsed.field)).toBe(instruction);
    expect(parseTaField(serializeTaField(parsed.field)).field).toEqual(parsed.field);
    expect(serializeTaField(parseTaField('TA \\i \\c 2 \\l "B"').field)).toBe(
      'TA \\l "B" \\c 2 \\i',
    );
    expect(serializeTaField({ longCitation: '' })).toBe('');
  });

  test('parses every TOA switch and serialises canonically', () => {
    const instruction =
      'TOA \\h \\c 2 \\b PartOne \\e " — " \\f \\g "–" \\l "; " \\p \\s cases \\d "-"';
    const { field, issues } = parseToaField(instruction);
    expect(issues).toEqual([]);
    expect(field).toEqual({
      category: 2,
      bookmark: 'PartOne',
      entrySeparator: ' — ',
      stripFormatting: true,
      rangeSeparator: '–',
      includeHeading: true,
      pageSeparator: '; ',
      passim: true,
      sequenceId: 'cases',
      sequenceSeparator: '-',
    });
    expect(serializeToaField(field)).toBe(instruction);
    expect(parseToaField(serializeToaField(field)).field).toEqual(field);
    // Word's own examples.
    expect(parseToaField('{ TOA \\h \\c 1 \\p \\f }').issues).toEqual([]);
    expect(serializeToaField(parseToaField('TOA \\c 2 \\h').field)).toBe('TOA \\h \\c 2');
    expect(serializeToaField({ category: 0 })).toBe('');
  });

  test('refuses by name instead of dropping data', () => {
    const taCases: Array<[string, string]> = [
      ['', 'empty field instruction'],
      ['XE "A"', 'not a TA field: XE'],
      ['TA \\c 1', 'missing long citation'],
      ['TA \\l "A" \\z "x"', 'unknown switch \\z'],
      ['TA \\l "A" \\b \\b', 'duplicate switch \\b'],
      ['TA \\l "A" \\s', 'switch \\s missing its argument'],
      ['TA \\l "A" \\c 17', '\\c category must be 1-16: 17'],
      ['TA \\l "A" \\c two', '\\c category must be 1-16: two'],
      ['TA "A" \\l "B"', 'long citation given both bare and with \\l'],
      ['TA \\l "unterminated', 'unterminated quoted string'],
    ];
    for (const [instruction, issue] of taCases) {
      const result = parseTaField(instruction);
      expect(result.field).toBeNull();
      expect(result.issues.join(' ')).toContain(issue);
    }
    const toaCases: Array<[string, string]> = [
      ['TA \\l "A"', 'not a TOA field: TA'],
      ['TOA \\h \\p', 'missing \\c category'],
      ['TOA \\c 0', '\\c category must be 1-16: 0'],
      ['TOA \\c 1 \\e "123456"', '\\e separator over five characters'],
      ['TOA \\c 1 \\d "-"', '\\d sequence separator without \\s identifier'],
      ['TOA \\c 1 "stray"', 'unexpected argument: stray'],
      ['TOA \\c 1 \\q', 'unknown switch \\q'],
    ];
    for (const [instruction, issue] of toaCases) {
      const result = parseToaField(instruction);
      expect(result.field).toBeNull();
      expect(result.issues.join(' ')).toContain(issue);
    }
    expect(parseTaField(42).field).toBeNull();
    expect(parseToaField(null).issues).toEqual(['empty field instruction']);
  });

  test('batch TA parse preserves order and per-field issues', () => {
    const results = parseTaFields(['TA \\l "A"', 'TA \\l "B" \\q', 'TA \\l "C" \\c 3']);
    expect(results.map((r) => r.field?.longCitation ?? null)).toEqual(['A', null, 'C']);
    expect(results[1]?.issues).toEqual(['unknown switch \\q']);
  });

  test('issues helpers name unrepresentable fields', () => {
    expect(taFieldIssues({})).toEqual(['missing long citation']);
    expect(taFieldIssues({ longCitation: 'A', rangeBookmark: 'two words' })).toEqual([
      'range bookmark contains whitespace: two words',
    ]);
    expect(toaFieldIssues({})).toEqual(['missing \\c category']);
    expect(toaFieldIssues({ category: 1, sequenceSeparator: '-' })).toEqual([
      '\\d sequence separator without \\s identifier',
    ]);
    expect(toaFieldIssues({ category: 1, includeHeading: true })).toEqual([]);
  });

  test('normalize is junk-tolerant with caps', () => {
    expect(normalizeTaField(null).longCitation).toBe('');
    expect(normalizeTaField({ longCitation: ' A ', category: 99, boldPage: 'yes' })).toEqual({
      longCitation: 'A',
      shortCitation: '',
      category: 0,
      rangeBookmark: '',
      boldPage: false,
      italicPage: false,
    });
    expect(normalizeToaField({ category: 3, entrySeparator: '1234567' }).entrySeparator).toBe(
      '12345',
    );
    expect(normalizeToaField({ category: 1.5 }).category).toBe(0);
  });

  test('TA to authorityMark maps Word category numbers, names losses', () => {
    const { field } = parseTaField('TA \\l "Ústava čl. 1" \\s "Ústava" \\c 7 \\r R1 \\b');
    const { mark, losses } = taFieldToAuthorityMark(field);
    expect(mark).toEqual({
      category: 'Constitutional Provisions',
      longCitation: 'Ústava čl. 1',
      shortCitation: 'Ústava',
    });
    expect(losses).toEqual([
      '\\r bookmark name lost: R1',
      '\\b bold page number has no mark attribute',
    ]);
    // Statutes is Word 2, not editor-list position; absent \c defaults Cases.
    expect(taFieldToAuthorityMark({ longCitation: 'A', category: 2 }).mark.category).toBe(
      'Statutes',
    );
    expect(taFieldToAuthorityMark({ longCitation: 'A' }).mark.category).toBe('Cases');
    const custom = taFieldToAuthorityMark({ longCitation: 'A', category: 6 });
    expect(custom.mark.category).toBe('Category 6');
    expect(custom.losses).toEqual(['\\c category 6 has no editor name, kept as label']);
  });

  test('authorityMark to TA round-trips named and numbered categories', () => {
    const statutes = authorityMarkToTaField({
      category: 'Statutes',
      longCitation: 'Zákon č. 89/2012 Sb.',
      shortCitation: 'OZ',
    });
    expect(statutes.losses).toEqual([]);
    expect(serializeTaField(statutes.field)).toBe('TA \\l "Zákon č. 89/2012 Sb." \\s "OZ" \\c 2');
    const numbered = authorityMarkToTaField({
      category: 'Category 6',
      longCitation: 'A',
      shortCitation: '',
    });
    expect(numbered.field.category).toBe(6);
    expect(numbered.losses).toEqual([]);
    const unknown = authorityMarkToTaField({
      category: 'Blogs',
      longCitation: 'A',
      shortCitation: '',
    });
    expect(unknown.field.category).toBe(0);
    expect(unknown.losses).toEqual(['category has no Word \\c number, omitted: Blogs']);
  });

  test('property: TA and TOA serialize→parse is identity (seeded)', () => {
    let seed = 0x45_09;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)] as T;
    const words = ['kůň', 'Loren v. Mendel', 'say "hi"', 'back\\slash', '§ 89'];
    const seps = ['', ', ', '; ', ' — ', '–', '-'];
    for (let n = 0; n < 200; n += 1) {
      const ta = normalizeTaField({
        longCitation: pick(words),
        shortCitation: rand() < 0.5 ? pick(words) : '',
        category: rand() < 0.7 ? 1 + Math.floor(rand() * 16) : 0,
        rangeBookmark: rand() < 0.3 ? `Range${n}` : '',
        boldPage: rand() < 0.5,
        italicPage: rand() < 0.5,
      });
      expect(taFieldIssues(ta)).toEqual([]);
      const parsedTa = parseTaField(serializeTaField(ta));
      expect(parsedTa.issues).toEqual([]);
      expect(parsedTa.field).toEqual(ta);

      const sequenceId = rand() < 0.4 ? `seq${n}` : '';
      const toa = normalizeToaField({
        category: 1 + Math.floor(rand() * 16),
        bookmark: rand() < 0.3 ? `Part${n}` : '',
        entrySeparator: pick(seps),
        stripFormatting: rand() < 0.5,
        rangeSeparator: pick(seps),
        includeHeading: rand() < 0.5,
        pageSeparator: pick(seps),
        passim: rand() < 0.5,
        sequenceId,
        sequenceSeparator: sequenceId && rand() < 0.5 ? pick(seps) : '',
      });
      expect(toaFieldIssues(toa)).toEqual([]);
      const parsedToa = parseToaField(serializeToaField(toa));
      expect(parsedToa.issues).toEqual([]);
      expect(parsedToa.field).toEqual(toa);
    }
  });
});
