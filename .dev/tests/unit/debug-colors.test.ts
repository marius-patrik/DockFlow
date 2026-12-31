import { describe, expect, test } from 'bun:test';
import {
  breakpointIconColorKey,
  DEBUG_COLOR_KEYS,
  debugColorContrast,
  debugConsoleColorKey,
  debugTokenColorKey,
  debugToolbarIconColorKey,
  parseDebugColor,
  planStackFrameDecorations,
  resolveDebugColors,
} from '../../../packages/client/src/lib/debug-colors';

describe('debug colours (PLAN 45)', () => {
  test('catalogue keys and css vars are unique, existing vars kept', () => {
    const keys = DEBUG_COLOR_KEYS.map((d) => d.key);
    const vars = DEBUG_COLOR_KEYS.map((d) => d.cssVar);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(vars).size).toBe(vars.length);
    const byKey = new Map(DEBUG_COLOR_KEYS.map((d) => [d.key, d.cssVar]));
    // Already wired through vscode-color-map.ts; the contract must agree.
    expect(byKey.get('debugToolBar.background')).toBe('--debug-toolbar-background');
    expect(byKey.get('statusBar.debuggingBackground')).toBe('--statusbar-debugging-background');
    expect(byKey.get('editor.stackFrameHighlightBackground')).toBe(
      '--editor-stack-frame-highlight-background',
    );
    expect(byKey.get('editor.focusedStackFrameHighlightBackground')).toBe(
      '--editor-focused-stack-frame-highlight-background',
    );
  });

  test('hex colours parse and normalise, short hex expands', () => {
    expect(parseDebugColor('#CC6633')).toEqual({
      r: 204,
      g: 102,
      b: 51,
      a: 1,
      hex: '#cc6633',
    });
    expect(parseDebugColor('#f00')?.hex).toBe('#ff0000');
    expect(parseDebugColor('#ffff0033')).toEqual({
      r: 255,
      g: 255,
      b: 0,
      a: 0.2,
      hex: '#ffff0033',
    });
    expect(parseDebugColor('red')).toBeNull();
    expect(parseDebugColor('rgb(255,0,0)')).toBeNull();
    expect(parseDebugColor('#12345')).toBeNull();
    expect(parseDebugColor(42)).toBeNull();
  });

  test('contrast is symmetric and spans 1 to 21', () => {
    const black = parseDebugColor('#000000');
    const white = parseDebugColor('#ffffff');
    if (!black || !white) throw new Error('parse failed');
    expect(debugColorContrast(black, white)).toBeCloseTo(21, 5);
    expect(debugColorContrast(white, black)).toBeCloseTo(21, 5);
    expect(debugColorContrast(black, black)).toBeCloseTo(1, 5);
  });

  test('theme values resolve to css vars; omitted keys fall back by name', () => {
    const resolved = resolveDebugColors({
      'debugToolBar.background': '#333333',
      'editor.stackFrameHighlightBackground': '#ffff0033',
      'statusBar.foreground': '#ffffff',
      'editor.background': '#1e1e1e',
    });
    expect(resolved.colors['debugToolBar.background']).toEqual({
      value: '#333333',
      source: 'theme',
      sourceKey: 'debugToolBar.background',
    });
    expect(resolved.cssVars['--debug-toolbar-background']).toBe('#333333');
    // Border and focused highlight inherit their named fallbacks.
    expect(resolved.colors['debugToolBar.border']).toEqual({
      value: '#333333',
      source: 'fallback',
      sourceKey: 'debugToolBar.background',
    });
    expect(resolved.colors['editor.focusedStackFrameHighlightBackground']).toEqual({
      value: '#ffff0033',
      source: 'fallback',
      sourceKey: 'editor.stackFrameHighlightBackground',
    });
    expect(resolved.colors['statusBar.debuggingForeground']).toEqual({
      value: '#ffffff',
      source: 'fallback',
      sourceKey: 'statusBar.foreground',
    });
    expect(resolved.missing).toContain('debugToolBar.border');
    expect(resolved.missing).toContain('debugIcon.breakpointForeground');
    // Unresolved keys publish no var rather than an invented colour.
    expect(resolved.colors['debugIcon.breakpointForeground']).toBeUndefined();
    expect(resolved.cssVars['--debug-icon-breakpoint-foreground']).toBeUndefined();
    expect(resolved.issues).toEqual([]);
  });

  test('invalid, unknown, transparent and low-contrast are named issues', () => {
    const resolved = resolveDebugColors({
      'debugToolBar.background': 'not-a-colour',
      'debugToolBar.bakground': '#333333',
      'editor.stackFrameHighlightBackground': '#ffff0000',
      'debugView.exceptionLabelForeground': '#777777',
      'debugView.exceptionLabelBackground': '#888888',
    });
    // The focused highlight inherits the transparent top highlight via
    // its fallback, so both stack-frame keys are named.
    expect(resolved.issues.map((issue) => issue.code)).toEqual([
      'unknown-key',
      'invalid-color',
      'transparent-highlight',
      'transparent-highlight',
      'low-contrast',
    ]);
    expect(resolved.issues[0]?.key).toBe('debugToolBar.bakground');
    expect(resolved.issues[2]?.key).toBe('editor.stackFrameHighlightBackground');
    expect(resolved.issues[3]?.key).toBe('editor.focusedStackFrameHighlightBackground');
  });

  test('icon, console and token helpers name catalogue keys', () => {
    const catalogue = new Set(DEBUG_COLOR_KEYS.map((d) => d.key));
    for (const state of [
      'verified',
      'disabled',
      'unverified',
      'currentStackframe',
      'stackframe',
    ] as const) {
      expect(catalogue.has(breakpointIconColorKey(state))).toBe(true);
    }
    expect(breakpointIconColorKey('currentStackframe')).toBe(
      'debugIcon.breakpointCurrentStackframeForeground',
    );
    expect(debugToolbarIconColorKey('stepOver')).toBe('debugIcon.stepOverForeground');
    expect(debugConsoleColorKey('input')).toBe('debugConsoleInputIcon.foreground');
    expect(debugTokenColorKey('string')).toBe('debugTokenExpression.string');
  });

  test('only a stopped session paints stack-frame decorations', () => {
    const frame = { source: 'src/main.ts', line: 42 };
    expect(planStackFrameDecorations({ state: 'running', topFrame: frame })).toEqual({
      decorations: [],
      reason: 'not-stopped',
      issues: [],
    });
    expect(planStackFrameDecorations({ state: 'terminated', topFrame: frame }).reason).toBe(
      'not-stopped',
    );
  });

  test('top and focused frames paint distinct highlights and glyphs', () => {
    const plan = planStackFrameDecorations({
      state: 'stopped',
      topFrame: { source: 'src/main.ts', line: 42, column: 3 },
      focusedFrame: { source: 'src/lib.ts', line: 7 },
      breakpointLocations: ['src/main.ts:42'],
    });
    expect(plan.issues).toEqual([]);
    expect(plan.decorations).toEqual([
      {
        kind: 'top',
        source: 'src/main.ts',
        line: 42,
        column: 3,
        highlightKey: 'editor.stackFrameHighlightBackground',
        glyphKey: 'debugIcon.breakpointCurrentStackframeForeground',
        breakpointAlsoHere: true,
      },
      {
        kind: 'focused',
        source: 'src/lib.ts',
        line: 7,
        highlightKey: 'editor.focusedStackFrameHighlightBackground',
        glyphKey: 'debugIcon.breakpointStackframeForeground',
        breakpointAlsoHere: false,
      },
    ]);
  });

  test('focusing the top frame paints one decoration, not two', () => {
    const frame = { source: 'src/main.ts', line: 42 };
    const plan = planStackFrameDecorations({
      state: 'stopped',
      topFrame: frame,
      focusedFrame: { ...frame },
    });
    expect(plan.decorations.map((d) => d.kind)).toEqual(['top']);
  });

  test('a frame with no usable location is refused by name', () => {
    const plan = planStackFrameDecorations({
      state: 'stopped',
      topFrame: { source: '', line: 0 },
      focusedFrame: { source: 'src/lib.ts', line: 7 },
    });
    expect(plan.decorations.map((d) => d.kind)).toEqual(['focused']);
    expect(plan.issues.map((issue) => issue.code)).toEqual(['invalid-frame']);
  });
});
