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

import { applyReplacementOnLine } from '../../src/lib/workspace-search/apply-replacement-on-line';
import { effectiveCaseSensitive } from '../../src/lib/workspace-search/effective-case-sensitive';
import { filterOpenEditors } from '../../src/lib/workspace-search/filter-open-editors';
import { resolveSearchSettings } from '../../src/lib/workspace-search/resolve-search-settings';

describe('resolveSearchSettings', () => {
  test('stock defaults and junk tolerance', () => {
    expect(resolveSearchSettings({})).toEqual({
      exclude: '',
      useIgnoreFiles: true,
      followSymlinks: false,
      smartCase: false,
      seedOnFocus: false,
    });
    expect(
      resolveSearchSettings({
        exclude: '**/dist/**',
        useIgnoreFiles: 'yes',
        followSymlinks: true,
        smartCase: true,
        seedOnFocus: 1,
      }),
    ).toEqual({
      exclude: '**/dist/**',
      useIgnoreFiles: true,
      followSymlinks: true,
      smartCase: true,
      seedOnFocus: false,
    });
  });
});

describe('effectiveCaseSensitive', () => {
  test('toggle wins, smart case reacts to uppercase incl. diacritics', () => {
    expect(effectiveCaseSensitive('foo', true, false)).toBe(true);
    expect(effectiveCaseSensitive('foo', false, true)).toBe(false);
    expect(effectiveCaseSensitive('Foo', false, true)).toBe(true);
    expect(effectiveCaseSensitive('Ľud', false, true)).toBe(true);
    expect(effectiveCaseSensitive('Foo', false, false)).toBe(false);
  });
});

describe('applyReplacementOnLine', () => {
  test('only the target line changes, CRLF preserved', () => {
    const result = applyReplacementOnLine('foo\r\nfoo foo\r\nfoo', 2, 'foo', 'bar', {});
    expect(result).toEqual({ content: 'foo\r\nbar bar\r\nfoo', count: 2 });
  });
  test('out-of-range and no-match are no-ops', () => {
    expect(applyReplacementOnLine('foo', 9, 'foo', 'bar', {})).toEqual({
      content: 'foo',
      count: 0,
    });
    expect(applyReplacementOnLine('foo', 1, 'zzz', 'bar', {}).count).toBe(0);
  });
  test('regex captures on the line', () => {
    expect(applyReplacementOnLine('a1\nb22', 2, '([a-z])(\\d+)', '$2$1', { regex: true })).toEqual({
      content: 'a1\n22b',
      count: 1,
    });
  });
});

describe('filterOpenEditors', () => {
  test('keeps only open-editor paths', () => {
    const results = [
      { path: 'a.ts', line: 1, preview: 'x' },
      { path: 'b.ts', line: null, preview: 'b.ts' },
      { path: 'src/a.ts', line: 2, preview: 'y' },
    ];
    expect(filterOpenEditors(results, ['a.ts']).map((r) => r.path)).toEqual(['a.ts']);
    expect(filterOpenEditors(results, [])).toEqual([]);
  });
});
