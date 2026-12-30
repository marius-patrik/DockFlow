import { describe, expect, test } from 'bun:test';
import { expandReplacement } from '../../../packages/client/src/lib/document/expand-replacement';
import { findDocumentMatches } from '../../../packages/client/src/lib/document/find-document-matches';
import { DEFAULT_FIND_OPTIONS } from '../../../packages/client/src/lib/document/find-replace';
import { matchSnippet } from '../../../packages/client/src/lib/document/match-snippet';
import { parseGoTo } from '../../../packages/client/src/lib/document/parse-go-to';
import { replaceDocumentMatches } from '../../../packages/client/src/lib/document/replace-document-matches';
import { soundex } from '../../../packages/client/src/lib/document/soundex';
import { wildcardToRegExpSource } from '../../../packages/client/src/lib/document/wildcard-to-reg-exp-source';
import { wordForms } from '../../../packages/client/src/lib/document/word-forms';

const opts = (partial: Partial<typeof DEFAULT_FIND_OPTIONS>) => ({
  ...DEFAULT_FIND_OPTIONS,
  ...partial,
});

describe('document find', () => {
  test('plain search is case-insensitive by default, exact with match case', () => {
    expect(findDocumentMatches('Cat cat CAT', 'cat')).toHaveLength(3);
    expect(findDocumentMatches('Cat cat CAT', 'cat', opts({ matchCase: true }))).toHaveLength(1);
  });

  test('whole words, prefix and suffix', () => {
    const text = 'cat category scatter cat';
    expect(findDocumentMatches(text, 'cat', opts({ wholeWords: true }))).toHaveLength(2);
    expect(findDocumentMatches(text, 'cat', opts({ matchPrefix: true }))).toHaveLength(3);
    expect(findDocumentMatches(text, 'cat', opts({ matchSuffix: true }))).toHaveLength(2);
  });

  test('special character codes', () => {
    expect(findDocumentMatches('a1 b22 c', '^#')).toHaveLength(3);
    expect(findDocumentMatches('one\ntwo\tthree', '^p')).toHaveLength(1);
    expect(findDocumentMatches('one\ntwo\tthree', '^t')).toHaveLength(1);
    expect(findDocumentMatches('a^b', '^^')).toHaveLength(1);
  });

  test('wildcards: ? * sets counts anchors groups', () => {
    const text = 'colour color colr 123 45';
    expect(
      findDocumentMatches(text, 'col*r', opts({ wildcards: true })).map((m) => m.text),
    ).toEqual(['colour', 'color', 'colr']);
    expect(findDocumentMatches('abc adc aec', 'a[bd]c', opts({ wildcards: true }))).toHaveLength(2);
    expect(findDocumentMatches('abc adc aec', 'a[!bd]c', opts({ wildcards: true }))).toHaveLength(
      1,
    );
    expect(findDocumentMatches(text, '[0-9]{3}', opts({ wildcards: true }))).toHaveLength(1);
    expect(findDocumentMatches('cat category', '<cat>', opts({ wildcards: true }))).toHaveLength(1);
    const grouped = findDocumentMatches(
      '2026-12-27',
      '([0-9]{4})-([0-9]{2})',
      opts({ wildcards: true }),
    );
    expect(grouped[0]?.groups).toEqual(['2026', '12']);
    expect(wildcardToRegExpSource('a\\?b')).toBe('a\\?b');
  });

  test('sounds like uses Soundex', () => {
    expect(soundex('Smith')).toBe(soundex('Smythe'));
    expect(soundex('Robert')).toBe('R163');
    const found = findDocumentMatches('Smith Smythe Jones', 'smith', opts({ soundsLike: true }));
    expect(found.map((m) => m.text)).toEqual(['Smith', 'Smythe']);
  });

  test('all word forms', () => {
    expect(wordForms('run')).toContain('running');
    const found = findDocumentMatches(
      'run runs running ran runner',
      'run',
      opts({ allWordForms: true }),
    );
    expect(found.map((m) => m.text)).toEqual(['run', 'runs', 'running', 'runner']);
  });

  test('ignore punctuation and white-space map back to original offsets', () => {
    const text = 'hello, world! hello world';
    const found = findDocumentMatches(
      text,
      'helloworld',
      opts({ ignorePunctuation: true, ignoreWhitespace: true }),
    );
    expect(found).toHaveLength(2);
    expect(found[0]?.text).toBe('hello, world');
    expect(text.slice(found[1]?.start, found[1]?.end)).toBe('hello world');
  });

  test('replacement expansion: found text, codes, groups', () => {
    const [match] = findDocumentMatches(
      '2026-12',
      '([0-9]{4})-([0-9]{2})',
      opts({ wildcards: true }),
    );
    expect(match && expandReplacement('\\2/\\1 (^&)^p', match)).toBe('12/2026 (2026-12)\n');
    expect(replaceDocumentMatches('cat CAT', 'cat', 'dog')).toEqual({
      text: 'dog dog',
      count: 2,
    });
  });

  test('snippet carries context', () => {
    const text = `${'a '.repeat(40)}needle${' b'.repeat(40)}`;
    const [match] = findDocumentMatches(text, 'needle');
    const snippet = match && matchSnippet(text, match);
    expect(snippet?.found).toBe('needle');
    expect(snippet?.before.startsWith('…')).toBe(true);
  });
});

describe('go to parsing', () => {
  test('bare and relative numbers are pages', () => {
    expect(parseGoTo('3')).toEqual({ target: 'page', value: '3', relative: null });
    expect(parseGoTo('+2')).toEqual({ target: 'page', value: null, relative: 2 });
    expect(parseGoTo('-1', 'heading')).toEqual({
      target: 'heading',
      value: null,
      relative: -1,
    });
  });

  test('named targets, plurals, next-of-kind, bookmarks', () => {
    expect(parseGoTo('heading 2')).toEqual({ target: 'heading', value: '2', relative: null });
    expect(parseGoTo('tables')).toEqual({ target: 'table', value: null, relative: null });
    expect(parseGoTo('bookmark intro')).toEqual({
      target: 'bookmark',
      value: 'intro',
      relative: null,
    });
    expect(parseGoTo('my mark')).toEqual({
      target: 'bookmark',
      value: 'my mark',
      relative: null,
    });
    expect(parseGoTo('  ')).toBeNull();
  });
});
