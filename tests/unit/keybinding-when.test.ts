import { describe, expect, test } from 'bun:test';
import { clearContextKeys, getContextKeys, setContextKey } from '@/lib/keybinding-when/context-keys';
import { whenClauseMatches } from '@/lib/keybinding-when/evaluate-when-clause';
import { parseWhenClause } from '@/lib/keybinding-when/parse-when-clause';
import { whenClausesAreDisjoint } from '@/lib/keybinding-when/when-clauses-are-disjoint';

describe('when-clause evaluation', () => {
  test('empty clause always matches; bare and negated keys', () => {
    expect(whenClauseMatches(undefined, {})).toBe(true);
    expect(whenClauseMatches('', {})).toBe(true);
    expect(whenClauseMatches('editorTextFocus', { editorTextFocus: true })).toBe(true);
    expect(whenClauseMatches('editorTextFocus', {})).toBe(false);
    expect(whenClauseMatches('!inputFocus', {})).toBe(true);
    expect(whenClauseMatches('!inputFocus', { inputFocus: true })).toBe(false);
  });

  test('&& binds tighter than ||, parentheses group', () => {
    const context = { a: true, b: false, c: false };
    expect(whenClauseMatches('a || b && c', context)).toBe(true);
    expect(whenClauseMatches('(a || b) && c', context)).toBe(false);
    expect(whenClauseMatches('a && !b && !c', context)).toBe(true);
  });

  test('equality with strings, numbers, booleans', () => {
    const context = { activePanelId: 'terminal', count: 2, zenMode: false };
    expect(whenClauseMatches("activePanelId == 'terminal'", context)).toBe(true);
    expect(whenClauseMatches("activePanelId != 'terminal'", context)).toBe(false);
    expect(whenClauseMatches('count == 2', context)).toBe(true);
    expect(whenClauseMatches("count == '2'", context)).toBe(true);
    expect(whenClauseMatches('zenMode == false', context)).toBe(true);
    expect(whenClauseMatches("missing == 'x'", context)).toBe(false);
    expect(whenClauseMatches("missing != 'x'", context)).toBe(true);
  });

  test('regex match and membership', () => {
    const context = { activePanelId: 'editor:/src/app.ts', openPanelIds: ['files', 'terminal'] };
    expect(whenClauseMatches('activePanelId =~ /^editor:/', context)).toBe(true);
    expect(whenClauseMatches('activePanelId =~ /^TERMINAL$/i', context)).toBe(false);
    expect(whenClauseMatches("'terminal' in openPanelIds", context)).toBe(true);
    expect(whenClauseMatches("'git' in openPanelIds", context)).toBe(false);
    expect(whenClauseMatches("'x' in missing", context)).toBe(false);
  });

  test('malformed expressions parse-error and never match', () => {
    for (const bad of ['a &&', '(a', "a == 'x", 'a =~ /[/', 'a b', "'x'", 'a === b']) {
      expect(parseWhenClause(bad).ok).toBe(false);
      expect(whenClauseMatches(bad, { a: true, b: true })).toBe(false);
    }
    expect(parseWhenClause('a && (b || !c)').ok).toBe(true);
  });
});

describe('when-clause disjointness', () => {
  test('negation and contradictory equality are disjoint', () => {
    expect(whenClausesAreDisjoint('editorTextFocus', '!editorTextFocus')).toBe(true);
    expect(
      whenClausesAreDisjoint("activePanelId == 'terminal'", "activePanelId == 'files'"),
    ).toBe(true);
    expect(
      whenClausesAreDisjoint('a && editorTextFocus', 'b && !editorTextFocus'),
    ).toBe(true);
  });

  test('overlapping or unconditional clauses are not disjoint', () => {
    expect(whenClausesAreDisjoint('a', 'b')).toBe(false);
    expect(whenClausesAreDisjoint('a', 'a')).toBe(false);
    expect(whenClausesAreDisjoint(undefined, '!a')).toBe(false);
    expect(whenClausesAreDisjoint('a', undefined)).toBe(false);
    expect(whenClausesAreDisjoint('a &&', '!a')).toBe(false);
  });
});

describe('context-key registry', () => {
  test('set, overwrite, clear', () => {
    clearContextKeys();
    setContextKey('activePanelId', 'files');
    setContextKey('openPanelIds', ['files']);
    expect(getContextKeys()).toEqual({ activePanelId: 'files', openPanelIds: ['files'] });
    setContextKey('activePanelId', undefined);
    expect(getContextKeys()).toEqual({ openPanelIds: ['files'] });
    clearContextKeys();
    expect(getContextKeys()).toEqual({});
  });
});
