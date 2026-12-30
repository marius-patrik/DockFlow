import { describe, expect, test } from 'bun:test';
import { applyReplacement } from '../../../plugins/explorer/functions/workspace-search/apply-replacement';
import { groupSearchResults } from '../../../plugins/explorer/functions/workspace-search/group-search-results';
import { highlightSegments } from '../../../plugins/explorer/functions/workspace-search/highlight-segments';
import { parseGlobList } from '../../../plugins/explorer/functions/workspace-search/parse-glob-list';

describe('parseGlobList', () => {
  test('splits commas but keeps brace groups together', () => {
    expect(parseGlobList('packages/client/src/**, *.{ts,tsx} ,docs/*.md')).toEqual([
      'packages/client/src/**',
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
    expect(groups[0]!.filenameMatch).toBe(true);
    expect(groups[0]!.matches).toHaveLength(1);
    expect(groups[1]!.filenameMatch).toBe(false);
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

import { applyReplacementOnLine } from '../../../plugins/explorer/functions/workspace-search/apply-replacement-on-line';
import { effectiveCaseSensitive } from '../../../plugins/explorer/functions/workspace-search/effective-case-sensitive';
import { filterOpenEditors } from '../../../plugins/explorer/functions/workspace-search/filter-open-editors';
import { resolveSearchSettings } from '../../../plugins/explorer/functions/workspace-search/resolve-search-settings';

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
      { path: 'packages/client/src/a.ts', line: 2, preview: 'y' },
    ];
    expect(filterOpenEditors(results, ['a.ts']).map((r) => r.path)).toEqual(['a.ts']);
    expect(filterOpenEditors(results, [])).toEqual([]);
  });
});

import { findMatchRanges } from '../../../plugins/explorer/functions/workspace-search/find-match-ranges';
import { normalizeSearchEditorSpec } from '../../../plugins/explorer/functions/workspace-search/normalize-search-editor-spec';
import { parseRemoteSearchOutput } from '../../../plugins/explorer/functions/workspace-search/parse-remote-search-output';
import { parseRipgrepSearchOutput } from '../../../plugins/explorer/functions/workspace-search/parse-ripgrep-search-output';
import { searchEditorTitle } from '../../../plugins/explorer/functions/workspace-search/search-editor-title';

describe('search editor spec', () => {
  test('junk becomes a blank editor, context clamps', () => {
    expect(normalizeSearchEditorSpec(null)).toEqual({
      query: '',
      caseSensitive: false,
      wholeWord: false,
      regex: false,
      include: '',
      exclude: '',
      contextLines: 1,
    });
    expect(normalizeSearchEditorSpec({ query: 'foo', contextLines: 99 }).contextLines).toBe(10);
    expect(normalizeSearchEditorSpec({ contextLines: -3 }).contextLines).toBe(0);
    expect(normalizeSearchEditorSpec({ caseSensitive: 'yes' }).caseSensitive).toBe(false);
    expect(normalizeSearchEditorSpec({}, 3).contextLines).toBe(3);
  });
  test('title carries the query', () => {
    expect(searchEditorTitle(normalizeSearchEditorSpec({ query: 'foo' }))).toBe('Search: foo');
    expect(searchEditorTitle(normalizeSearchEditorSpec({}))).toBe('Search');
  });
});

describe('parseRipgrepSearchOutput', () => {
  const event = (type: string, path: string, line: number, text: string) =>
    JSON.stringify({ type, data: { path: { text: path }, lines: { text }, line_number: line } });
  test('context attaches before/after, shared between close matches', () => {
    const output = [
      event('context', './a.ts', 1, 'before\n'),
      event('match', './a.ts', 2, 'foo\n'),
      event('context', './a.ts', 3, 'between\n'),
      event('match', './a.ts', 4, 'foo again\n'),
      event('context', './a.ts', 5, 'after\n'),
      event('match', './.env', 1, 'foo\n'),
    ].join('\n');
    const { results, truncated } = parseRipgrepSearchOutput(output, 10, 1, (p) => p !== '.env');
    expect(truncated).toBe(false);
    expect(results).toHaveLength(2);
    expect(results[0]!.contextBefore).toEqual([{ line: 1, preview: 'before' }]);
    expect(results[0]!.contextAfter).toEqual([{ line: 3, preview: 'between' }]);
    expect(results[1]!.contextBefore).toEqual([{ line: 3, preview: 'between' }]);
    expect(results[1]!.contextAfter).toEqual([{ line: 5, preview: 'after' }]);
  });
  test('cap truncates, zero context drops context events', () => {
    const output = [event('match', 'a.ts', 1, 'foo'), event('match', 'a.ts', 2, 'foo')].join('\n');
    const parsed = parseRipgrepSearchOutput(output, 1, 0, () => true);
    expect(parsed.results).toHaveLength(1);
    expect(parsed.truncated).toBe(true);
    expect(parsed.results[0]!.contextBefore).toBeUndefined();
  });
});

describe('parseRemoteSearchOutput', () => {
  test('rg/grep -C format with separators', () => {
    const output = [
      'packages/client/src/my-file.ts-1-before',
      'packages/client/src/my-file.ts:2:foo',
      'packages/client/src/my-file.ts-3-after',
      '--',
      'b.ts:9:foo',
    ].join('\n');
    const results = parseRemoteSearchOutput(output, 10, 1, () => true);
    expect(results).toHaveLength(2);
    expect(results[0]!.path).toBe('packages/client/src/my-file.ts');
    expect(results[0]!.contextBefore).toEqual([{ line: 1, preview: 'before' }]);
    expect(results[0]!.contextAfter).toEqual([{ line: 3, preview: 'after' }]);
    expect(results[1]!.contextBefore).toBeUndefined();
  });
});

describe('findMatchRanges', () => {
  test('1-based exclusive-end ranges, options honoured', () => {
    expect(findMatchRanges('a Foo b foo', 'foo', {})).toEqual([
      { startColumn: 3, endColumn: 6 },
      { startColumn: 9, endColumn: 12 },
    ]);
    expect(findMatchRanges('cats cat', 'cat', { wholeWord: true })).toEqual([
      { startColumn: 6, endColumn: 9 },
    ]);
    expect(findMatchRanges('x', '(', { regex: true })).toEqual([]);
    expect(findMatchRanges('x', '', {})).toEqual([]);
  });
});
