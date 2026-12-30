import { describe, expect, test } from 'bun:test';
import { profileFromFiles } from '../../../packages/client/src/lib/theme-stack';
import {
  normaliseVscodeThemePath,
  parseVscodeThemeJsonc,
  type ResolvedVscodeTheme,
  resolveVscodeThemeInclude,
  VSCODE_THEME_INCLUDE_MAX_DEPTH,
  type VscodeThemeIncludeIssue,
  vscodeThemeIncludeTargets,
} from '../../../packages/client/src/lib/vscode-theme-include';

const BASE = `{
  // base theme
  "name": "Base",
  "type": "dark",
  "semanticHighlighting": true,
  "colors": {
    "editor.background": "#1e1e1e",
    "editor.foreground": "#d4d4d4",
    "sideBar.background": "#252526",
  },
  "tokenColors": [{ "scope": "comment", "settings": { "foreground": "#6a9955" } }],
  "semanticTokenColors": { "variable": "#9cdcfe", "property": "#9cdcfe" },
}`;

const CHILD = `{
  "name": "Child",
  "include": "./base.json",
  "colors": { "editor.background": "#000000" },
  "tokenColors": [{ "scope": "keyword", "settings": { "foreground": "#569cd6" } }],
  "semanticTokenColors": { "variable": "#ffffff" },
}`;

describe('VS Code theme include + JSONC (row 50)', () => {
  test('JSONC: comments and trailing commas parse, markers in strings survive', () => {
    const parsed = parseVscodeThemeJsonc(
      '{ /* block */ "name": "a // not a comment /* nor this */", "colors": {}, }',
    ) as Record<string, unknown>;
    expect(parsed.name).toBe('a // not a comment /* nor this */');
    expect(parsed.colors).toEqual({});
    expect(parseVscodeThemeJsonc('{ "name": ')).toBeNull();
    expect(parseVscodeThemeJsonc('/* unterminated')).toBeNull();
    expect(parseVscodeThemeJsonc('[1, 2,]')).toEqual([1, 2]);
  });

  test('include merge: child wins per key, token rules append, scalars inherit', () => {
    const { doc, chain, issues }: ResolvedVscodeTheme = resolveVscodeThemeInclude('child.json', {
      'base.json': BASE,
      'child.json': CHILD,
    });
    expect(issues).toEqual([]);
    expect(chain).toEqual(['child.json', 'base.json']);
    expect(doc?.name).toBe('Child');
    expect(doc?.type).toBe('dark');
    expect(doc?.semanticHighlighting).toBe(true);
    expect(doc?.include).toBeUndefined();
    expect(doc?.colors).toEqual({
      'editor.background': '#000000',
      'editor.foreground': '#d4d4d4',
      'sideBar.background': '#252526',
    });
    expect(((doc?.tokenColors ?? []) as { scope: string }[]).map((rule) => rule.scope)).toEqual([
      'comment',
      'keyword',
    ]);
    expect(doc?.semanticTokenColors).toEqual({ variable: '#ffffff', property: '#9cdcfe' });
  });

  test('nested includes resolve relative to each including file', () => {
    const { doc, chain, issues } = resolveVscodeThemeInclude('themes/child.json', {
      'themes/child.json': '{"include": "../shared/mid.json", "colors": {"a": "#111111"}}',
      'shared/mid.json': '{"include": "./base.json", "colors": {"b": "#222222"}}',
      'shared/base.json': '{"name": "Deep", "colors": {"a": "#999999", "c": "#333333"}}',
    });
    expect(issues).toEqual([]);
    expect(chain).toEqual(['themes/child.json', 'shared/mid.json', 'shared/base.json']);
    expect(doc?.name).toBe('Deep');
    expect(doc?.colors).toEqual({ a: '#111111', b: '#222222', c: '#333333' });
  });

  test('named refusals: missing, cycle, absolute, URL, escape, non-string', () => {
    const codes = (files: Record<string, string>, entry = 'child.json') =>
      resolveVscodeThemeInclude(entry, files).issues.map((issue) => issue.code);
    expect(codes({ 'child.json': '{"include": "./nope.json", "colors": {}}' })).toEqual([
      'missing-include',
    ]);
    expect(
      codes({
        'child.json': '{"include": "./base.json", "colors": {}}',
        'base.json': '{"include": "./child.json", "colors": {}}',
      }),
    ).toEqual(['include-cycle']);
    expect(codes({ 'child.json': '{"include": "/etc/theme.json", "colors": {}}' })).toEqual([
      'include-not-relative',
    ]);
    expect(
      codes({ 'child.json': '{"include": "https://example.com/t.json", "colors": {}}' }),
    ).toEqual(['include-not-relative']);
    expect(codes({ 'child.json': '{"include": "../outside.json", "colors": {}}' })).toEqual([
      'include-escapes-import',
    ]);
    expect(codes({ 'child.json': '{"include": 42, "colors": {}}' })).toEqual([
      'include-not-string',
    ]);
    expect(codes({ 'child.json': 'not json' })).toEqual(['parse-error']);
    expect(codes({}, 'ghost.json')).toEqual(['missing-entry']);
  });

  test('a refused include still merges the child remainder, never guesses', () => {
    const { doc } = resolveVscodeThemeInclude('child.json', {
      'child.json': '{"name": "Solo", "include": "./nope.json", "colors": {"a": "#111111"}}',
    });
    expect(doc?.name).toBe('Solo');
    expect(doc?.colors).toEqual({ a: '#111111' });
    expect(doc?.include).toBeUndefined();
  });

  test('wrongly-typed fields are named and the base value stands', () => {
    const { doc, issues } = resolveVscodeThemeInclude('child.json', {
      'base.json': BASE,
      'child.json':
        '{"include": "./base.json", "colors": "red", "tokenColors": {}, "semanticTokenColors": []}',
    });
    expect(issues.map((issue) => issue.code)).toEqual([
      'invalid-field',
      'invalid-field',
      'invalid-field',
    ]);
    expect(((doc?.colors ?? {}) as Record<string, string>)['editor.background']).toBe('#1e1e1e');
    expect(((doc?.tokenColors ?? []) as unknown[]).length).toBe(1);
  });

  test('a chain deeper than the cap is refused by name', () => {
    const files: Record<string, string> = {};
    const depth = VSCODE_THEME_INCLUDE_MAX_DEPTH + 3;
    for (let i = 0; i < depth; i += 1) {
      files[`t${i}.json`] = JSON.stringify({
        include: `./t${i + 1}.json`,
        colors: { [`k${i}`]: '#111111' },
      });
    }
    files[`t${depth}.json`] = '{"colors": {"last": "#222222"}}';
    const { issues } = resolveVscodeThemeInclude('t0.json', files);
    const codes: VscodeThemeIncludeIssue['code'][] = issues.map((issue) => issue.code);
    expect(codes).toEqual(['include-too-deep']);
    expect(normaliseVscodeThemePath('./themes/../base.json')).toBe('base.json');
    expect(normaliseVscodeThemePath('../base.json')).toBeNull();
  });

  test('include targets name the bases in a bundle', () => {
    expect([...vscodeThemeIncludeTargets({ 'base.json': BASE, 'child.json': CHILD })]).toEqual([
      'base.json',
    ]);
  });

  test('child override wins for every generated colour key', () => {
    const baseColors: Record<string, string> = {};
    const childColors: Record<string, string> = {};
    for (let i = 0; i < 50; i += 1) {
      baseColors[`key.${i}`] = '#aaaaaa';
      if (i % 2 === 0) childColors[`key.${i}`] = '#bbbbbb';
    }
    const { doc, issues } = resolveVscodeThemeInclude('child.json', {
      'base.json': JSON.stringify({ colors: baseColors }),
      'child.json': JSON.stringify({ include: './base.json', colors: childColors }),
    });
    expect(issues).toEqual([]);
    const merged = (doc?.colors ?? {}) as Record<string, string>;
    for (let i = 0; i < 50; i += 1) {
      expect(merged[`key.${i}`]).toBe(i % 2 === 0 ? '#bbbbbb' : '#aaaaaa');
    }
  });

  test('profileFromFiles imports the child merged over its base, either order', () => {
    for (const files of [
      { 'base.json': BASE, 'child.json': CHILD },
      { 'child.json': CHILD, 'base.json': BASE },
    ]) {
      const profile = profileFromFiles(files);
      expect(profile?.manifest.label).toBe('Child');
      const settings = profile?.layers.color?.settings as Record<string, unknown>;
      expect(settings['appearance.theme']).toBe('dark');
      const vars = settings['appearance.themeVars'] as { dark: Record<string, string> };
      // Child override lands; base-only colours survive the import.
      expect(vars.dark['--editor-background']).toBe('#000000');
      expect(vars.dark['--editor-foreground']).toBe('#d4d4d4');
      expect(vars.dark['--sidebar']).toBe('#252526');
    }
  });

  test('profileFromFiles imports an include-only child and a JSONC theme', () => {
    const profile = profileFromFiles({
      'base.json': BASE,
      'child.json': '{ "name": "Only Include", "include": "./base.json", }',
    });
    expect(profile?.manifest.label).toBe('Only Include');
    const settings = profile?.layers.color?.settings as Record<string, unknown>;
    const vars = settings['appearance.themeVars'] as { dark: Record<string, string> };
    expect(vars.dark['--editor-background']).toBe('#1e1e1e');
  });
});
