import { describe, expect, test } from 'bun:test';
import { clearContextKeys } from '@/lib/keybinding-when/clear-context-keys';
import { whenClauseMatches } from '@/lib/keybinding-when/evaluate-when-clause';
import { getContextKeys } from '@/lib/keybinding-when/get-context-keys';
import { parseWhenClause } from '@/lib/keybinding-when/parse-when-clause';
import { setContextKey } from '@/lib/keybinding-when/set-context-key';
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
    const context = {
      activePanelId: 'editor:/packages/client/src/app.ts',
      openPanelIds: ['files', 'terminal'],
    };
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
    expect(whenClausesAreDisjoint("activePanelId == 'terminal'", "activePanelId == 'files'")).toBe(
      true,
    );
    expect(whenClausesAreDisjoint('a && editorTextFocus', 'b && !editorTextFocus')).toBe(true);
  });

  test('equality vs inequality, including negated equality', () => {
    expect(
      whenClausesAreDisjoint("activePanelId == 'terminal'", "activePanelId != 'terminal'"),
    ).toBe(true);
    expect(
      whenClausesAreDisjoint("!(activePanelId == 'terminal')", "activePanelId == 'terminal'"),
    ).toBe(true);
    expect(whenClausesAreDisjoint("activePanelId == 'terminal'", "activePanelId != 'files'")).toBe(
      false,
    );
    expect(whenClausesAreDisjoint('a && count == 2', 'b && count != 2')).toBe(true);
  });

  test('loose equality coincides: numeric string and boolean forms overlap', () => {
    // The evaluator compares loosely, so these pairs can both hold
    // and must not be reported disjoint (that would hide a conflict).
    expect(whenClausesAreDisjoint("count == '2'", 'count == 2')).toBe(false);
    expect(whenClausesAreDisjoint('flag == true', 'flag == 1')).toBe(false);
    expect(whenClausesAreDisjoint("count == '2'", 'count != 2')).toBe(true);
    expect(whenClausesAreDisjoint("count == '2'", 'count == 3')).toBe(true);
  });

  test('truthiness against equality, with the loose-0 trap excluded', () => {
    expect(whenClausesAreDisjoint('!editorTextFocus', 'editorTextFocus == true')).toBe(true);
    expect(whenClausesAreDisjoint('!activePanelId', "activePanelId == 'terminal'")).toBe(true);
    expect(whenClausesAreDisjoint('activePanelId', "activePanelId == ''")).toBe(true);
    // '0' is truthy yet loosely equals false and 0: not disjoint.
    expect(whenClausesAreDisjoint('!flag', 'flag == false')).toBe(false);
    expect(whenClausesAreDisjoint('flag', 'flag == 0')).toBe(false);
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

describe('when-clause keybinding dispatch', () => {
  test('same key dispatches by clause; settings override and clear', async () => {
    const { conflictsFor } = await import('@/lib/conflicts-for');
    const { handleBinding } = await import('@/lib/handle-binding');
    const { registerCommand } = await import('@/lib/register-command');
    const { setWhenClauseOverrides } = await import('@/lib/set-when-clause-overrides');
    const { whenClauseFor } = await import('@/lib/when-clause-for');
    const { findDuplicateBindings } = await import(
      '@dockflow/plugin-preferences/functions/keybinding-conflict/find-duplicate-bindings'
    );
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'test.when-editor',
        label: 'Editor action',
        category: 'Test',
        defaultBinding: 'mod+shift+u',
        whenClause: 'editorTextFocus',
        handler: () => ran.push('editor'),
      }),
      registerCommand({
        id: 'test.when-other',
        label: 'Other action',
        category: 'Test',
        defaultBinding: 'mod+shift+u',
        whenClause: '!editorTextFocus',
        handler: () => ran.push('other'),
      }),
    ];
    try {
      clearContextKeys();
      expect(handleBinding('mod+shift+u')).toBe(true);
      setContextKey('editorTextFocus', true);
      expect(handleBinding('mod+shift+u')).toBe(true);
      expect(ran).toEqual(['other', 'editor']);
      // Disjoint clauses: no conflict, no duplicate warning.
      expect(conflictsFor('mod+shift+u', 'test.when-editor')).toEqual([]);
      expect(
        findDuplicateBindings([
          { id: 'test.when-editor', binding: 'mod+shift+u', whenClause: 'editorTextFocus' },
          { id: 'test.when-other', binding: 'mod+shift+u', whenClause: '!editorTextFocus' },
        ]).size,
      ).toBe(0);
      // Settings override replaces the registered default; '' clears it.
      setWhenClauseOverrides({ 'test.when-editor': "activePanelId == 'terminal'" });
      expect(whenClauseFor('test.when-editor')).toBe("activePanelId == 'terminal'");
      expect(handleBinding('mod+shift+u')).toBe(false);
      setWhenClauseOverrides({ 'test.when-editor': '' });
      expect(whenClauseFor('test.when-editor')).toBe('');
      expect(handleBinding('mod+shift+u')).toBe(true);
      expect(ran).toEqual(['other', 'editor', 'editor']);
    } finally {
      setWhenClauseOverrides({});
      clearContextKeys();
      for (const dispose of disposers) dispose();
    }
  });
});

describe('keybindings.whenClauses profile layer', () => {
  test('layers merge per command, user diff is per command, junk dropped', async () => {
    const { EMPTY_PROFILE_STATE, parseProfileFolder, resolveStack, userOverrides } = await import(
      '@/lib/theme-stack'
    );
    const folder = parseProfileFolder({
      manifest: { id: 'test-profile', label: 'Test', stack: ['keybindings'] },
      layers: {
        keybindings: {
          kind: 'keybindings',
          label: 'keys',
          settings: {
            'keybindings.whenClauses': {
              'app.palette': 'editorTextFocus',
              evil: { nested: true },
            },
          },
        },
      },
    });
    expect(folder?.layers.keybindings?.settings['keybindings.whenClauses']).toEqual({
      'app.palette': 'editorTextFocus',
    });
    const state = {
      ...EMPTY_PROFILE_STATE,
      userProfiles: folder ? [folder] : [],
      stack: [{ profileId: 'test-profile', kind: 'keybindings' as const, enabled: true }],
    };
    const resolved = resolveStack(state);
    expect(resolved['keybindings.whenClauses']).toEqual({ 'app.palette': 'editorTextFocus' });
    // Editing one clause diffs only that command; deleting diffs as cleared.
    expect(
      userOverrides({ 'keybindings.whenClauses': { 'app.palette': '!inputFocus' } }, resolved),
    ).toEqual({ 'keybindings.whenClauses': { 'app.palette': '!inputFocus' } });
    expect(userOverrides({ 'keybindings.whenClauses': {} }, resolved)).toEqual({
      'keybindings.whenClauses': { 'app.palette': '' },
    });
  });
});

describe('shell context keys', () => {
  test('publishes visibility, panel and focus keys', async () => {
    const { publishShellContextKeys } = await import(
      '@/lib/keybinding-when/publish-shell-context-keys'
    );
    clearContextKeys();
    publishShellContextKeys(
      {
        hiddenRegions: ['titlebar'],
        zenMode: false,
        secondaryOpen: true,
        secondarySidebarOpen: false,
        activePanelId: 'terminal',
        panelIds: ['files', 'terminal'],
      },
      { closest: (selector: string) => (selector === '.xterm' ? {} : null) },
    );
    const context = getContextKeys();
    expect(context.sideBarVisible).toBe(true);
    expect(context.titleBarVisible).toBe(false);
    expect(context.panelVisible).toBe(true);
    expect(context.auxiliaryBarVisible).toBe(false);
    expect(context.terminalFocus).toBe(true);
    expect(context.editorTextFocus).toBe(false);
    expect(context.isInDiffEditor).toBe(false);
    expect(whenClauseMatches("panelVisible && activePanelId == 'terminal'", context)).toBe(true);
    expect(whenClauseMatches("'files' in openPanelIds", context)).toBe(true);
    publishShellContextKeys(
      {
        hiddenRegions: [],
        zenMode: false,
        secondaryOpen: false,
        secondarySidebarOpen: false,
        activePanelId: null,
        panelIds: [],
      },
      {
        closest: (selector: string) =>
          selector === '.monaco-editor' || selector === '.monaco-diff-editor' ? {} : null,
      },
    );
    expect(getContextKeys().editorTextFocus).toBe(true);
    expect(getContextKeys().isInDiffEditor).toBe(true);
    clearContextKeys();
  });
});
