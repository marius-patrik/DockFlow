import { describe, expect, test } from 'bun:test';
import { VSCODE_COLOR_MAP } from '../../../packages/client/src/lib/vscode-color-map';
import {
  exportVscodeTheme,
  parseVscodeTokenColors,
} from '../../../packages/client/src/lib/vscode-theme-export';

describe('VS Code theme export (§17)', () => {
  test('vars export through the reverse colour map, shared vars expand to every key', () => {
    const out = exportVscodeTheme({
      name: '  My Theme  ',
      vars: {
        '--editor-background': '#1F1F1F',
        '--editor-foreground': '#cccccc',
        '--background': '#181818',
        '--sidebar': '#181818',
      },
    });
    expect(out.document.name).toBe('My Theme');
    expect(out.document.type).toBe('dark');
    expect(out.document.colors['editor.background']).toBe('#1f1f1f');
    expect(out.document.colors['editor.foreground']).toBe('#cccccc');
    expect(out.document.colors['sideBar.background']).toBe('#181818');
    // --background paints both panel and breadcrumb in Dockflow, so
    // the exported theme carries both VS Code keys at that colour.
    expect(out.document.colors['panel.background']).toBe('#181818');
    expect(out.document.colors['breadcrumb.background']).toBe('#181818');
    expect(out.exportedColorKeys).toEqual([...out.exportedColorKeys].sort());
    expect(out.skipped).toEqual([]);
    expect(JSON.parse(out.text)).toEqual(out.document);
    expect(out.text.endsWith('\n')).toBe(true);
  });

  test('syntax vars export as tokenColors with their font styles', () => {
    const out = exportVscodeTheme({
      vars: {
        '--editor-background': '#ffffff',
        '--editor-keyword': '#0000ff',
        '--editor-comment': '#008000',
        '--editor-heading': '#800000',
      },
    });
    expect(out.document.type).toBe('light');
    expect(out.document.tokenColors).toEqual([
      { scope: 'comment', settings: { foreground: '#008000', fontStyle: 'italic' } },
      { scope: 'markup.heading', settings: { foreground: '#800000', fontStyle: 'bold' } },
      { scope: 'keyword', settings: { foreground: '#0000ff' } },
    ]);
    expect(out.exportedTokenScopes).toEqual(['comment', 'markup.heading', 'keyword']);
  });

  test('non-hex and unmapped vars are named in skipped, never emitted', () => {
    const out = exportVscodeTheme({
      type: 'hc-dark',
      vars: {
        '--editor-background': 'var(--background)',
        '--primary': 'oklch(0.6 0.1 250)',
        '--made-up-var': '#123456',
        '--ring': '#007fd4',
      },
    });
    expect(out.document.type).toBe('hc-dark');
    expect(out.document.colors).toEqual({ focusBorder: '#007fd4' });
    expect(out.document.tokenColors).toBeUndefined();
    expect(out.skipped).toEqual([
      { var: '--editor-background', reason: 'not-hex' },
      { var: '--made-up-var', reason: 'no-vscode-key' },
      { var: '--primary', reason: 'not-hex' },
    ]);
  });

  test('empty vars export an empty dark theme with the default name', () => {
    const out = exportVscodeTheme({ vars: {} });
    expect(out.document).toEqual({ name: 'Dockflow theme', type: 'dark', colors: {} });
    expect(out.exportedColorKeys).toEqual([]);
  });
});

describe('VS Code tokenColors parse (§17)', () => {
  test('global rule, string/array/comma scopes and aliases land on syntax vars', () => {
    const parsed = parseVscodeTokenColors({
      tokenColors: [
        { settings: { foreground: '#D4D4D4', background: '#1E1E1E' } },
        { scope: 'keyword', settings: { foreground: '#569CD6' } },
        { scope: ['entity.name.class', 'support.type'], settings: { foreground: '#4ec9b0' } },
        { scope: 'string, comment.line', settings: { foreground: '#ce9178' } },
      ],
    });
    expect(parsed.vars).toEqual({
      '--editor-foreground': '#d4d4d4',
      '--editor-background': '#1e1e1e',
      '--editor-keyword': '#569cd6',
      '--editor-type': '#4ec9b0',
      '--editor-string': '#ce9178',
      '--editor-comment': '#ce9178',
    });
    expect(parsed.unmappedScopes).toEqual([]);
    expect(parsed.invalid).toEqual([]);
  });

  test('later rules override earlier; unmapped and invalid rules are named', () => {
    const parsed = parseVscodeTokenColors({
      tokenColors: [
        { scope: 'keyword', settings: { foreground: '#111111' } },
        { scope: 'keyword', settings: { foreground: '#222222' } },
        { scope: 'markup.raw.inline', settings: { foreground: '#333333' } },
        { scope: 'string', settings: { foreground: 'url(evil)' } },
        { scope: 'comment', settings: { fontStyle: 'italic' } },
        'junk',
      ],
    });
    expect(parsed.vars).toEqual({ '--editor-keyword': '#222222' });
    expect(parsed.unmappedScopes).toEqual(['markup.raw.inline']);
    expect(parsed.invalid).toEqual([
      { scope: 'string', reason: 'not-hex' },
      { scope: 'comment', reason: 'no-foreground' },
      { scope: '(rule)', reason: 'malformed-rule' },
    ]);
  });

  test('no tokenColors parses empty; a non-array tokenColors is refused by name', () => {
    expect(parseVscodeTokenColors({ colors: {} })).toEqual({
      vars: {},
      unmappedScopes: [],
      invalid: [],
    });
    expect(parseVscodeTokenColors(null).vars).toEqual({});
    expect(parseVscodeTokenColors({ tokenColors: 'keyword' }).invalid).toEqual([
      { scope: 'tokenColors', reason: 'malformed-rule' },
    ]);
  });

  test('round-trip: exported syntax vars parse back to the same vars', () => {
    const vars = {
      '--editor-keyword': '#569cd6',
      '--editor-string': '#ce9178',
      '--editor-comment': '#6a9955',
      '--editor-function': '#dcdcaa',
    };
    const out = exportVscodeTheme({ vars });
    expect(parseVscodeTokenColors(out.document).vars).toEqual(vars);
    // Every exported colour key resolves back through the import map.
    const coloured = exportVscodeTheme({
      vars: { '--editor-background': '#1e1e1e', '--sidebar': '#252526' },
    });
    for (const [key, value] of Object.entries(coloured.document.colors)) {
      expect(VSCODE_COLOR_MAP[key]).toBeDefined();
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
