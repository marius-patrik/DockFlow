import { describe, expect, test } from 'bun:test';
import {
  normalizeHexColor,
  resolveColorCustomizations,
  resolveTokenColorCustomizations,
  themeScopeName,
} from '../../../packages/client/src/lib/vscode-theme-customizations';

describe('VS Code per-theme colour customisations (row 50)', () => {
  test('scope keys parse, plain keys are global, malformed scopes are named', () => {
    expect(themeScopeName('[Default Dark Modern]')).toBe('Default Dark Modern');
    expect(themeScopeName('editor.background')).toBeNull();
    expect(themeScopeName('[Default Dark Modern')).toBe('');
    expect(themeScopeName('[]')).toBe('');
  });

  test('hex normalises case and expands short forms for Monaco', () => {
    expect(normalizeHexColor('#AABBCC')).toBe('#aabbcc');
    expect(normalizeHexColor('#abc')).toBe('#aabbcc');
    expect(normalizeHexColor('#abcd')).toBe('#aabbccdd');
    expect(normalizeHexColor(' #11223344 ')).toBe('#11223344');
    expect(normalizeHexColor('url(evil)')).toBeNull();
    expect(normalizeHexColor('var(--x)')).toBeNull();
    expect(normalizeHexColor(42)).toBeNull();
  });

  test('precedence: base < global < active theme scope, projected to vars', () => {
    const resolved = resolveColorCustomizations({
      themeId: 'Default Dark Modern',
      themeLabel: 'Dark Modern',
      baseColors: {
        'editor.background': '#1f1f1f',
        'editor.foreground': '#cccccc',
        'sideBar.background': '#181818',
      },
      customizations: {
        'editor.foreground': '#eeeeee',
        'statusBar.background': '#007acc',
        '[Default Dark Modern]': { 'editor.background': '#101010' },
        '[Default Light Modern]': { 'editor.background': '#ffffff' },
      },
    });
    expect(resolved.colors).toEqual({
      'editor.background': '#101010',
      'editor.foreground': '#eeeeee',
      'sideBar.background': '#181818',
      'statusBar.background': '#007acc',
    });
    expect(resolved.sources).toEqual({
      'editor.background': 'theme',
      'editor.foreground': 'global',
      'sideBar.background': 'base',
      'statusBar.background': 'global',
    });
    expect(resolved.vars['--editor-background']).toBe('#101010');
    expect(resolved.vars['--editor-foreground']).toBe('#eeeeee');
    expect(resolved.vars['--sidebar']).toBe('#181818');
    expect(resolved.vars['--statusbar-background']).toBe('#007acc');
    expect(resolved.ignoredScopes).toEqual(['Default Light Modern']);
    expect(resolved.issues).toEqual([]);
  });

  test('a scope may name the theme by label instead of id', () => {
    const resolved = resolveColorCustomizations({
      themeId: 'Default Light Modern',
      themeLabel: 'Light Modern',
      customizations: { '[Light Modern]': { 'editor.background': '#ffffff' } },
    });
    expect(resolved.colors['editor.background']).toBe('#ffffff');
    expect(resolved.sources['editor.background']).toBe('theme');
    expect(resolved.ignoredScopes).toEqual([]);
  });

  test('unmapped keys stay in colors, out of vars, and are named', () => {
    const resolved = resolveColorCustomizations({
      themeId: 'Default Dark Modern',
      customizations: { 'madeUp.key': '#123456', 'editor.background': '#000000' },
    });
    expect(resolved.colors['madeUp.key']).toBe('#123456');
    expect(Object.values(resolved.vars)).toEqual(['#000000']);
    expect(resolved.issues.map((issue) => issue.code)).toEqual(['unmapped-color-key']);
    expect(resolved.issues[0]?.key).toBe('madeUp.key');
  });

  test('invalid values and malformed blocks are named, never applied', () => {
    const resolved = resolveColorCustomizations({
      themeId: 'Default Dark Modern',
      baseColors: { 'editor.background': '#1f1f1f' },
      customizations: {
        'editor.background': 'url(evil)',
        '[Default Dark Modern': { 'editor.foreground': '#ffffff' },
        '[Default Dark Modern]': 'not-an-object',
      },
    });
    expect(resolved.colors).toEqual({ 'editor.background': '#1f1f1f' });
    expect(resolved.issues.map((issue) => issue.code).sort()).toEqual([
      'invalid-color-value',
      'malformed-theme-scope',
      'theme-scope-not-object',
    ]);
    const notObject = resolveColorCustomizations({
      themeId: 'Default Dark Modern',
      customizations: '#fff',
    });
    expect(notObject.colors).toEqual({});
    expect(notObject.issues.map((issue) => issue.code)).toEqual(['customizations-not-object']);
    const absent = resolveColorCustomizations({
      themeId: 'Default Dark Modern',
      customizations: undefined,
    });
    expect(absent).toEqual({ colors: {}, vars: {}, sources: {}, ignoredScopes: [], issues: [] });
  });

  test('token customisations: global then theme scope, per key and per scope', () => {
    const resolved = resolveTokenColorCustomizations({
      themeId: 'Default Dark Modern',
      themeLabel: 'Dark Modern',
      customizations: {
        comments: '#6a9955',
        strings: { foreground: '#ce9178', fontStyle: 'italic' },
        textMateRules: [
          { scope: 'keyword.control, storage.type', settings: { foreground: '#c586c0' } },
          { scope: ['entity.name.function'], settings: { foreground: '#dcdcaa' } },
        ],
        '[Default Dark Modern]': {
          comments: { foreground: '#7ca668', fontStyle: 'italic' },
          textMateRules: [
            { scope: ['keyword.control', 'storage.type'], settings: { fontStyle: 'bold' } },
          ],
        },
        '[Monokai]': { comments: '#75715e' },
      },
    });
    expect(resolved.simple.comments).toEqual({ foreground: '#7ca668', fontStyle: 'italic' });
    expect(resolved.simple.strings).toEqual({ foreground: '#ce9178', fontStyle: 'italic' });
    expect(resolved.textMateRules).toEqual([
      { scope: ['keyword.control', 'storage.type'], foreground: '#c586c0', fontStyle: 'bold' },
      { scope: ['entity.name.function'], foreground: '#dcdcaa' },
    ]);
    expect(resolved.ignoredScopes).toEqual(['Monokai']);
    expect(resolved.issues).toEqual([]);
  });

  test('unknown token keys and bad rules are named, valid ones still land', () => {
    const resolved = resolveTokenColorCustomizations({
      themeId: 'Default Dark Modern',
      customizations: {
        keywords: '#569cd6',
        bogus: '#ffffff',
        numbers: 'not-a-colour',
        textMateRules: [
          { settings: { foreground: '#ffffff' } },
          { scope: 'comment', settings: { foreground: '#6a9955' } },
        ],
      },
    });
    expect(resolved.simple).toEqual({ keywords: { foreground: '#569cd6' } });
    expect(resolved.textMateRules).toEqual([{ scope: ['comment'], foreground: '#6a9955' }]);
    expect(resolved.issues.map((issue) => issue.code).sort()).toEqual([
      'invalid-color-value',
      'invalid-token-rule',
      'unknown-token-key',
    ]);
  });
});
