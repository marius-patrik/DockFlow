import { describe, expect, test } from 'bun:test';
import { applyReplacement } from '../../src/lib/workspace-search/apply-replacement';
import { groupSearchResults } from '../../src/lib/workspace-search/group-search-results';
import { highlightSegments } from '../../src/lib/workspace-search/highlight-segments';
import { parseGlobList } from '../../src/lib/workspace-search/parse-glob-list';

describe('parseGlobList', () => {
  test('splits commas but keeps brace groups together', () => {
    expect(parseGlobList('src/**, *.{ts,tsx} ,docs/*.md')).toEqual([
      'src/**',
      '*.{ts,tsx}',
      'docs/*.md',
    ]);
  });
  test('drops absolute and parent-escaping patterns', () => {
    expect(parseGlobList('/etc/**, ../secret, ok/**')).toEqual(['ok/**']);
    expect(parseGlobList(undefined)).toEqual([]);
    expect(parseGlobList(' , ')).toEqual([]);
  });
});

describe('applyReplacement', () => {
  test('fixed string, case-insensitive by default, literal replacement', () => {
    const result = applyReplacement('Foo foo FOO', 'foo', '$1bar', {});
    expect(result).toEqual({ content: '$1bar $1bar $1bar', count: 3 });
  });
  test('case sensitive + whole word', () => {
    const result = applyReplacement('cat Cat cats cat.', 'cat', 'dog', {
      caseSensitive: true,
      wholeWord: true,
    });
    expect(result).toEqual({ content: 'dog Cat cats dog.', count: 2 });
  });
  test('regex capture references', () => {
    const result = applyReplacement('a1 b22', '([a-z])(\\d+)', '$2$1', { regex: true });
    expect(result).toEqual({ content: '1a 22b', count: 2 });
  });
  test('invalid regex throws', () => {
    expect(() => applyReplacement('x', '(', 'y', { regex: true })).toThrow();
  });
});

describe('groupSearchResults', () => {
  test('groups by file, filename hit flagged, order preserved', () => {
    const groups = groupSearchResults([
      { path: 'a.ts', line: null, preview: 'a.ts' },
      { path: 'b.ts', line: 3, preview: 'x' },
      { path: 'a.ts', line: 9, preview: 'y' },
    ]);
    expect(groups.map((g) => g.path)).toEqual(['a.ts', 'b.ts']);
    expect(groups[0].filenameMatch).toBe(true);
    expect(groups[0].matches).toHaveLength(1);
    expect(groups[1].filenameMatch).toBe(false);
  });
});

describe('highlightSegments', () => {
  test('marks matches, invalid regex falls back to plain', () => {
    expect(highlightSegments('a Foo b foo', 'foo', {})).toEqual([
      { text: 'a ', match: false },
      { text: 'Foo', match: true },
      { text: ' b ', match: false },
      { text: 'foo', match: true },
    ]);
    expect(highlightSegments('abc', '(', { regex: true })).toEqual([{ text: 'abc', match: false }]);
  });
});
