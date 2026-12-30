import { describe, expect, test } from 'bun:test';
import {
  indexMarkToXeField,
  normalizeXeField,
  parseXeField,
  parseXeFields,
  serializeXeField,
  xeFieldIssues,
  xeFieldToIndexMark,
} from '../../../packages/client/src/lib/document/xe-field';

describe('document XE field round-trip', () => {
  test('parses entry levels and every switch', () => {
    const { field, issues } = parseXeField(
      ' XE "kůň:tažný" \\b \\i \\f "a" \\y "kun" ',
    );
    expect(issues).toEqual([]);
    expect(field).toEqual({
      levels: ['kůň', 'tažný'],
      boldPage: true,
      italicPage: true,
      rangeBookmark: '',
      crossReference: '',
      entryType: 'a',
      yomi: 'kun',
    });
  });

  test('parses \\r range and \\t cross-reference forms, braces tolerated', () => {
    expect(parseXeField('{ XE "Alpha" \\r AlphaRange }').field?.rangeBookmark).toBe(
      'AlphaRange',
    );
    expect(parseXeField('XE "Alpha" \\t "See Beta"').field?.crossReference).toBe(
      'See Beta',
    );
    // Unquoted single-word entry (Word writes quotes, readers accept both).
    expect(parseXeField('XE Alpha').field?.levels).toEqual(['Alpha']);
    // Lowercase field name and switches.
    expect(parseXeField('xe "Alpha" \\B').field?.boldPage).toBe(true);
  });

  test('serialize is canonical and round-trips exactly', () => {
    const instruction = 'XE "Entry:Sub" \\b \\i \\t "See also" \\f "c" \\y "entry"';
    const parsed = parseXeField(instruction);
    expect(parsed.issues).toEqual([]);
    expect(serializeXeField(parsed.field)).toBe(instruction);
    expect(parseXeField(serializeXeField(parsed.field)).field).toEqual(parsed.field);
    // Switch order in the source does not matter; output order is fixed.
    expect(serializeXeField(parseXeField('XE "A" \\y "a" \\i \\b').field)).toBe(
      'XE "A" \\b \\i \\y "a"',
    );
  });

  test('escaped quotes and backslashes in entry text round-trip', () => {
    const field = normalizeXeField({ levels: ['say "hi"', 'back\\slash'] });
    const instruction = serializeXeField(field);
    expect(instruction).toBe('XE "say \\"hi\\":back\\\\slash"');
    expect(parseXeField(instruction).field).toEqual(field);
  });

  test('refuses by name instead of dropping data', () => {
    const cases: Array<[string, string]> = [
      ['', 'empty field instruction'],
      ['TOC \\o "1-3"', 'not an XE field: TOC'],
      ['XE', 'missing entry text'],
      ['XE ""', 'empty entry text'],
      ['XE "unterminated', 'unterminated quoted string'],
      ['XE "A" \\z "x"', 'unknown switch \\z'],
      ['XE "A" \\b \\b', 'duplicate switch \\b'],
      ['XE "A" \\t', 'switch \\t missing its argument'],
      ['XE "A" \\f "ab"', '\\f type must be one letter a-z: ab'],
      ['XE "A" \\r Range \\t "See B"', '\\r page range and \\t cross-reference'],
      ['XE "A" "B"', 'unexpected argument: B'],
    ];
    for (const [instruction, issue] of cases) {
      const result = parseXeField(instruction);
      expect(result.field).toBeNull();
      expect(result.issues.join(' ')).toContain(issue);
    }
    expect(parseXeField(42).field).toBeNull();
    expect(parseXeField(null).issues).toEqual(['empty field instruction']);
  });

  test('batch parse preserves order and per-field issues', () => {
    const results = parseXeFields(['XE "A"', 'XE "B" \\q', 'XE "C" \\i']);
    expect(results.map((r) => r.field?.levels[0] ?? null)).toEqual(['A', null, 'C']);
    expect(results[1]?.issues).toEqual(['unknown switch \\q']);
  });

  test('xeFieldIssues names unrepresentable fields', () => {
    expect(xeFieldIssues({ levels: [] })).toEqual(['missing entry text']);
    expect(xeFieldIssues({ levels: ['a:b'] })).toEqual([
      "level contains ':' separator: a:b",
    ]);
    expect(
      xeFieldIssues({ levels: ['A'], rangeBookmark: 'two words' }),
    ).toEqual(['range bookmark contains whitespace: two words']);
    expect(xeFieldIssues({ levels: ['A', 'B'], boldPage: true })).toEqual([]);
    expect(serializeXeField({ levels: [] })).toBe('');
  });

  test('normalize is junk-tolerant with caps', () => {
    expect(normalizeXeField(null).levels).toEqual([]);
    expect(
      normalizeXeField({
        levels: [' A ', '', 7, 'B'],
        entryType: 'AB',
        boldPage: 'yes',
        rangeBookmark: ' Range ',
      }),
    ).toEqual({
      levels: ['A', 'B'],
      boldPage: false,
      italicPage: false,
      rangeBookmark: 'Range',
      crossReference: '',
      entryType: '',
      yomi: '',
    });
    expect(normalizeXeField({ entryType: 'Z' }).entryType).toBe('z');
  });

  test('XE to indexMark names every loss', () => {
    const { field } = parseXeField('XE "A:B:C" \\b \\r Range1 \\f "a" \\y "a"');
    const { mark, losses } = xeFieldToIndexMark(field);
    expect(mark).toEqual({
      main: 'A',
      sub: 'B:C',
      crossReference: '',
      pageRange: true,
    });
    expect(losses).toEqual([
      'levels past subentry collapse into sub: C',
      '\\r bookmark name lost: Range1',
      '\\b bold page number has no mark attribute',
      '\\f index type lost: a',
      '\\y yomi sort key lost: a',
    ]);
    const clean = xeFieldToIndexMark(parseXeField('XE "A:B" \\t "See C"').field);
    expect(clean.losses).toEqual([]);
    expect(clean.mark.crossReference).toBe('See C');
  });

  test('property: serialize→parse is identity for representable fields (seeded)', () => {
    let seed = 0x45_08;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = <T,>(items: T[]): T => items[Math.floor(rand() * items.length)] as T;
    const words = ['kůň', 'Alpha', 'say "hi"', 'back\\slash', 'žluťoučký', 'a b'];
    for (let n = 0; n < 200; n += 1) {
      const range = rand() < 0.3;
      const field = normalizeXeField({
        levels: [pick(words), ...(rand() < 0.5 ? [pick(words)] : [])],
        boldPage: rand() < 0.5,
        italicPage: rand() < 0.5,
        rangeBookmark: range ? `Range${n}` : '',
        crossReference: !range && rand() < 0.3 ? `See ${pick(words)}` : '',
        entryType: rand() < 0.3 ? pick(['a', 'b', 'z']) : '',
        yomi: rand() < 0.3 ? pick(words) : '',
      });
      expect(xeFieldIssues(field)).toEqual([]);
      const parsed = parseXeField(serializeXeField(field));
      expect(parsed.issues).toEqual([]);
      expect(parsed.field).toEqual(field);
    }
  });

  test('indexMark to XE round-trips, range needs a named bookmark', () => {
    const plain = indexMarkToXeField({
      main: 'kůň',
      sub: 'tažný',
      crossReference: '',
      pageRange: false,
    });
    expect(plain.losses).toEqual([]);
    expect(serializeXeField(plain.field)).toBe('XE "kůň:tažný"');

    const ranged = indexMarkToXeField(
      { main: 'A', sub: '', crossReference: '', pageRange: true },
      { rangeBookmark: 'AlphaRange' },
    );
    expect(ranged.losses).toEqual([]);
    expect(serializeXeField(ranged.field)).toBe('XE "A" \\r AlphaRange');

    const unnamed = indexMarkToXeField({
      main: 'A',
      sub: '',
      crossReference: '',
      pageRange: true,
    });
    expect(unnamed.losses).toEqual(['pageRange mark has no bookmark name for \\r']);
    expect(serializeXeField(unnamed.field)).toBe('XE "A"');

    const both = indexMarkToXeField(
      { main: 'A', sub: '', crossReference: 'See B', pageRange: true },
      { rangeBookmark: 'AlphaRange' },
    );
    expect(both.losses).toEqual([
      '\\t cross-reference dropped: \\r page range takes precedence',
    ]);
    expect(both.field.crossReference).toBe('');
  });
});
