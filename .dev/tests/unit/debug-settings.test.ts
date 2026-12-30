import { describe, expect, test } from 'bun:test';
import {
  canPlaceBreakpoint,
  confirmExitWhileDebugging,
  DEBUG_SETTING_SPECS,
  debugConsolePresentation,
  debugSettingSpec,
  decideOnTaskErrors,
  planDebugBreak,
  planDebugEnd,
  planDebugStart,
  resolveDebugSettings,
  validateDebugSettingCatalogue,
} from '../../../packages/client/src/lib/debug-settings';

const defaults = resolveDebugSettings([]);

describe('debug settings (PLAN 45)', () => {
  test('catalogue is self-consistent and covers the core debug.* keys', () => {
    expect(validateDebugSettingCatalogue()).toEqual([]);
    for (const key of [
      'debug.openDebug',
      'debug.internalConsoleOptions',
      'debug.onTaskErrors',
      'debug.saveBeforeStart',
      'debug.allowBreakpointsEverywhere',
      'debug.toolBarLocation',
    ]) {
      expect(debugSettingSpec(key)).toBeDefined();
    }
    expect(DEBUG_SETTING_SPECS.length).toBeGreaterThanOrEqual(20);
  });

  test('defaults are the VS Code defaults, provenance default', () => {
    expect(defaults.values['debug.openDebug']).toBe('openOnDebugBreak');
    expect(defaults.values['debug.internalConsoleOptions']).toBe('openOnFirstSessionStart');
    expect(defaults.values['debug.onTaskErrors']).toBe('prompt');
    expect(defaults.values['debug.saveBeforeStart']).toBe('allEditorsInActiveGroup');
    expect(defaults.values['debug.focusWindowOnBreak']).toBe(true);
    expect(defaults.provenance['debug.openDebug']).toBe('default');
    expect(defaults.issues).toEqual([]);
  });

  test('layer precedence folder > workspace > remote > user, any input order', () => {
    const resolved = resolveDebugSettings([
      { scope: 'folder', values: { 'debug.openDebug': 'never' } },
      { scope: 'user', values: { 'debug.openDebug': 'openOnSessionStart' } },
      { scope: 'workspace', values: { 'debug.openDebug': 'openOnFirstSessionStart' } },
    ]);
    expect(resolved.values['debug.openDebug']).toBe('never');
    expect(resolved.provenance['debug.openDebug']).toBe('folder');
  });

  test('invalid values are named and dropped; lower layer stands', () => {
    const resolved = resolveDebugSettings([
      { scope: 'user', values: { 'debug.openDebug': 'openOnSessionStart' } },
      {
        scope: 'workspace',
        values: {
          'debug.openDebug': 'sometimes',
          'debug.focusWindowOnBreak': 'yes',
          'debug.console.fontSize': 500,
          'debug.noSuchSetting': true,
          'editor.fontSize': 12,
        },
      },
    ]);
    expect(resolved.values['debug.openDebug']).toBe('openOnSessionStart');
    expect(resolved.values['debug.focusWindowOnBreak']).toBe(true);
    expect(resolved.values['debug.console.fontSize']).toBe(14);
    expect(resolved.issues.map((issue) => [issue.key, issue.code])).toEqual([
      ['debug.openDebug', 'invalid-value'],
      ['debug.focusWindowOnBreak', 'invalid-type'],
      ['debug.console.fontSize', 'out-of-range'],
      ['debug.noSuchSetting', 'unknown-setting'],
    ]);
  });

  test('start plan: save modes, first-session console, status bar', () => {
    const dirty = [
      { id: 'a', untitled: false, inActiveGroup: true },
      { id: 'b', untitled: true, inActiveGroup: true },
      { id: 'c', untitled: false, inActiveGroup: false },
    ];
    const first = planDebugStart(defaults, { isFirstSession: true, dirtyEditors: dirty });
    expect(first.saveEditorIds).toEqual(['a', 'b']);
    expect(first.openDebugView).toBe(false); // default opens on break, not start
    expect(first.openDebugConsole).toBe(true); // first session only
    expect(first.showInStatusBar).toBe(true);
    expect(first.toolBarLocation).toBe('floating');

    const second = planDebugStart(defaults, { isFirstSession: false, dirtyEditors: dirty });
    expect(second.openDebugConsole).toBe(false);

    const nonUntitled = resolveDebugSettings([
      { scope: 'user', values: { 'debug.saveBeforeStart': 'nonUntitledEditorsInActiveGroup' } },
    ]);
    expect(
      planDebugStart(nonUntitled, { isFirstSession: false, dirtyEditors: dirty }).saveEditorIds,
    ).toEqual(['a']);

    const none = resolveDebugSettings([
      { scope: 'user', values: { 'debug.saveBeforeStart': 'none', 'debug.openDebug': 'never' } },
    ]);
    const plan = planDebugStart(none, { isFirstSession: true, dirtyEditors: dirty });
    expect(plan.saveEditorIds).toEqual([]);
    expect(plan.openDebugView).toBe(false);
  });

  test('break plan follows openDebug + focusWindowOnBreak', () => {
    expect(planDebugBreak(defaults)).toEqual({
      openDebugView: true,
      focusWindow: true,
      showBreakpointsInOverviewRuler: false,
    });
    const quiet = resolveDebugSettings([
      {
        scope: 'user',
        values: { 'debug.openDebug': 'never', 'debug.focusWindowOnBreak': false },
      },
    ]);
    expect(planDebugBreak(quiet).openDebugView).toBe(false);
    expect(planDebugBreak(quiet).focusWindow).toBe(false);
  });

  test('task errors: prompt needs a choice, abort/debugAnyway decide', () => {
    expect(decideOnTaskErrors(defaults)).toEqual({ action: 'prompt', needsUserChoice: true });
    expect(decideOnTaskErrors(defaults, 'debugAnyway')).toEqual({
      action: 'debugAnyway',
      needsUserChoice: false,
    });
    const abort = resolveDebugSettings([
      { scope: 'user', values: { 'debug.onTaskErrors': 'abort' } },
    ]);
    expect(decideOnTaskErrors(abort, 'debugAnyway')).toEqual({
      action: 'abort',
      needsUserChoice: false,
    });
  });

  test('end plan and exit confirmation are opt-in', () => {
    expect(planDebugEnd(defaults, { readonlyEditorIds: ['x'] })).toEqual({
      openExplorer: false,
      closeEditorIds: [],
    });
    const tidy = resolveDebugSettings([
      {
        scope: 'user',
        values: {
          'debug.openExplorerOnEnd': true,
          'debug.closeReadonlyTabsOnEnd': true,
          'debug.confirmOnExit': 'always',
        },
      },
    ]);
    expect(planDebugEnd(tidy, { readonlyEditorIds: ['x', 'y'] })).toEqual({
      openExplorer: true,
      closeEditorIds: ['x', 'y'],
    });
    expect(confirmExitWhileDebugging(tidy, true)).toBe(true);
    expect(confirmExitWhileDebugging(tidy, false)).toBe(false);
    expect(confirmExitWhileDebugging(defaults, true)).toBe(false);
  });

  test('breakpoint placement gate honours allowBreakpointsEverywhere', () => {
    expect(canPlaceBreakpoint(defaults, { languageHasDebugger: true }).allowed).toBe(true);
    const refused = canPlaceBreakpoint(defaults, { languageHasDebugger: false });
    expect(refused.allowed).toBe(false);
    expect(refused.reason).toContain('debug.allowBreakpointsEverywhere');
    const everywhere = resolveDebugSettings([
      { scope: 'user', values: { 'debug.allowBreakpointsEverywhere': true } },
    ]);
    expect(canPlaceBreakpoint(everywhere, { languageHasDebugger: false }).allowed).toBe(true);
  });

  test('console presentation inherits editor font when unset or zero', () => {
    const editor = { fontFamily: 'JetBrains Mono', fontSize: 13 };
    expect(debugConsolePresentation(defaults, editor)).toEqual({
      fontFamily: 'JetBrains Mono',
      fontSize: 14,
      lineHeightPx: 19.6,
      wordWrap: true,
      historySuggestions: true,
      collapseIdenticalLines: true,
    });
    const inherit = resolveDebugSettings([
      {
        scope: 'user',
        values: { 'debug.console.fontSize': 0, 'debug.console.lineHeight': 2 },
      },
    ]);
    const presentation = debugConsolePresentation(inherit, editor);
    expect(presentation.fontSize).toBe(13);
    expect(presentation.lineHeightPx).toBe(26);
  });
});
