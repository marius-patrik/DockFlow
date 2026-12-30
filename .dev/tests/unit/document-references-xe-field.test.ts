import { describe, expect, test } from 'bun:test';
import {
  EMPTY_XE_FIELD_ENTRY,
  indexMarkToXeField,
  normalizeXeFieldEntry,
  parseXeField,
  serializeXeField,
  type XeFieldEntry,
  xeFieldToIndexMark,
} from '../../../packages/client/src/lib/document/references-xe-field';

const full: XeFieldEntry = {
  main: 'Žluťoučký kůň',
  sub: 'úprk',
  crossReference: 'See also Kůň',
  pageRangeBookmark: 'range1',
  indexType: 'a',
  boldPageNumber: true,
  italicPageNumber: true,
  yomi: 'zlutoucky',
};

describe('XE field serialise', () => {
  test('full entry emits entry text and every switch', () => {
    expect(serializeXeField(full)).toBe(
      'XE "Žluťoučký kůň:úprk" \\t "See also Kůň" \\r range1 \\f "a" \\b \\i \\y "zlutoucky"',
    );
  });

  test('bare main entry, and empty main refused', () => {
    expect(serializeXeField({ main: 'Index' })).toBe('XE "Index"');
    expect(serializeXeField({ main: '  ' })).toBe('');
    expect(serializeXeField(null)).toBe('');
    expect(serializeXeField('junk')).toBe('');
  });

  test('junk is normalised away before serialising', () => {
    expect(
      serializeXeField({
        main: ' A ',
        indexType: 'toolong',
        pageRangeBookmark: 'two words',
        boldPageNumber: 'yes',
        extra: 'dropped',
      }),
    ).toBe('XE "A" \\r two');
  });
});

describe('XE field parse', () => {
  test('parses braces, switch order and bare entry token', () => {
    expect(parseXeField('{ XE Index \\i \\b }')).toEqual({
      ...EMPTY_XE_FIELD_ENTRY,
      main: 'Index',
      boldPageNumber: true,
      italicPageNumber: true,
    });
    expect(parseXeField('xe "Main:Sub" \\t "See X"')).toEqual({
      ...EMPTY_XE_FIELD_ENTRY,
      main: 'Main',
      sub: 'Sub',
      crossReference: 'See X',
    });
  });

  test('non-XE and entry-less instructions parse to null', () => {
    expect(parseXeField('TOC \\o "1-3"')).toBeNull();
    expect(parseXeField('XE \\b')).toBeNull();
    expect(parseXeField('')).toBeNull();
  });

  test('unknown switches are skipped with their quoted value', () => {
    expect(parseXeField('XE "Main" \\z "mystery" \\b')).toEqual({
      ...EMPTY_XE_FIELD_ENTRY,
      main: 'Main',
      boldPageNumber: true,
    });
  });
});

describe('XE field round trip', () => {
  const cases: XeFieldEntry[] = [
    full,
    { ...EMPTY_XE_FIELD_ENTRY, main: 'Solo' },
    { ...EMPTY_XE_FIELD_ENTRY, main: 'Ratio 1:2', sub: 'a:b "quoted" \\ path' },
    {
      ...EMPTY_XE_FIELD_ENTRY,
      main: 'Cross',
      crossReference: 'See "Other: thing"',
      indexType: '2',
    },
  ];

  test('parse(serialize(entry)) is the normalised entry', () => {
    for (const entry of cases) {
      expect(parseXeField(serializeXeField(entry))).toEqual(normalizeXeFieldEntry(entry));
      expect(parseXeField(`{ ${serializeXeField(entry)} }`)).toEqual(normalizeXeFieldEntry(entry));
    }
  });

  test('seeded property: generated entries round-trip exactly', () => {
    let seed = 0x45_23;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const pick = <T>(items: T[]): T => items[Math.floor(next() * items.length)] as T;
    const words = ['Alpha', 'kůň', 'a:b', 'say "hi"', 'back\\slash', 'x y', ''];
    for (let n = 0; n < 200; n += 1) {
      const entry: XeFieldEntry = {
        main: pick(words) || 'Main',
        sub: pick(words),
        crossReference: pick(words),
        pageRangeBookmark: pick(['', 'bm1', 'range_2']),
        indexType: pick(['', 'a', 'B', '3']),
        boldPageNumber: next() < 0.5,
        italicPageNumber: next() < 0.5,
        yomi: pick(words),
      };
      expect(parseXeField(serializeXeField(entry))).toEqual(normalizeXeFieldEntry(entry));
    }
  });
});

describe('XE field ↔ editor index mark', () => {
  test('mark to entry keeps main/sub/cross-reference', () => {
    const { entry, losses } = indexMarkToXeField({
      main: 'Main',
      sub: 'Sub',
      crossReference: 'See X',
      pageRange: false,
    });
    expect(entry).toEqual({
      ...EMPTY_XE_FIELD_ENTRY,
      main: 'Main',
      sub: 'Sub',
      crossReference: 'See X',
    });
    expect(losses).toEqual([]);
  });

  test('bare pageRange flag is a named loss, not a fake \\r', () => {
    const { entry, losses } = indexMarkToXeField({
      main: 'Main',
      sub: '',
      crossReference: '',
      pageRange: true,
    });
    expect(serializeXeField(entry)).toBe('XE "Main"');
    expect(losses).toEqual(['pageRange flag has no bookmark name for the \\r switch']);
  });

  test('entry to mark names every field-only piece dropped', () => {
    const { mark, losses } = xeFieldToIndexMark(full);
    expect(mark).toEqual({
      main: 'Žluťoučký kůň',
      sub: 'úprk',
      crossReference: 'See also Kůň',
      pageRange: true,
    });
    expect(losses).toEqual([
      'page-range bookmark "range1" (\\r)',
      'index type "a" (\\f)',
      'bold page number (\\b)',
      'italic page number (\\i)',
      'yomi "zlutoucky" (\\y)',
    ]);
  });
});
