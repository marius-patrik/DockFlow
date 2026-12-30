import { describe, expect, test } from 'bun:test';
import {
  exportSemanticTokenColors,
  parseSemanticTokenColors,
  resolveSemanticTokenCustomizations,
  resolveSemanticTokenStyle,
  toMonacoSemanticTokenColors,
} from '../../../packages/client/src/lib/vscode-semantic-token-colors';

const THEME = {
  name: 'Fixture',
  type: 'dark',
  semanticHighlighting: true,
  semanticTokenColors: {
    variable: '#9CDCFE',
    'variable.readonly': '#4fc1ff',
    'property.declaration': { foreground: '#d7ba7d', bold: true },
    '*.deprecated': { strikethrough: true },
    'class:typescript': '#4ec9b0',
    comment: '#6a9955',
    'myCustomType.myModifier': '#abc',
  },
};

describe('VS Code semantic token colours (PLAN row 50)', () => {
  test('parses selectors, styles and the semanticHighlighting flag', () => {
    const parsed = parseSemanticTokenColors(THEME);
    expect(parsed.semanticHighlighting).toBe(true);
    expect(parsed.invalid).toEqual([]);
    expect(parsed.rules).toHaveLength(7);
    const property = parsed.rules.find((rule) => rule.selector === 'property.declaration');
    expect(property?.type).toBe('property');
    expect(property?.modifiers).toEqual(['declaration']);
    expect(property?.style).toEqual({ foreground: '#d7ba7d', bold: true });
    const scoped = parsed.rules.find((rule) => rule.selector === 'class:typescript');
    expect(scoped?.language).toBe('typescript');
    // Short hex expands: Monaco refuses short hex token colours.
    const custom = parsed.rules.find((rule) => rule.selector === 'myCustomType.myModifier');
    expect(custom?.style.foreground).toBe('#aabbcc');
    expect(parsed.customTypes).toEqual(['myCustomType']);
    expect(parsed.customModifiers).toEqual(['myModifier']);
  });

  test('bare selectors project onto syntax vars, scoped rules stay rules', () => {
    const parsed = parseSemanticTokenColors(THEME);
    expect(parsed.vars).toEqual({
      '--editor-variable': '#9cdcfe',
      '--editor-readonly': '#4fc1ff',
      '--editor-comment': '#6a9955',
    });
  });

  test('absent field parses empty; junk is named, never guessed', () => {
    expect(parseSemanticTokenColors({ name: 'Plain' }).rules).toEqual([]);
    expect(parseSemanticTokenColors({ name: 'Plain' }).semanticHighlighting).toBeNull();
    const junk = parseSemanticTokenColors({
      semanticTokenColors: {
        'not a selector!': '#ffffff',
        variable: 'url(evil)',
        keyword: { foreground: '#c586c0', wobble: true },
        string: 42,
      },
    });
    expect(junk.rules.map((rule) => rule.selector)).toEqual(['keyword']);
    expect(junk.invalid).toContainEqual({
      selector: 'not a selector!',
      reason: 'malformed-selector',
    });
    expect(junk.invalid).toContainEqual({ selector: 'variable', reason: 'not-hex' });
    expect(junk.invalid).toContainEqual({ selector: 'keyword', reason: 'unknown-style-key' });
    expect(junk.invalid).toContainEqual({ selector: 'string', reason: 'malformed-style' });
    expect(parseSemanticTokenColors({ semanticTokenColors: ['variable'] }).invalid).toContainEqual({
      selector: 'semanticTokenColors',
      reason: 'malformed-document',
    });
  });

  test('resolution: exact type, modifiers and language win per property', () => {
    const { rules } = parseSemanticTokenColors(THEME);
    // Readonly variable takes the modifier rule's colour.
    expect(resolveSemanticTokenStyle(rules, { type: 'variable', modifiers: ['readonly'] })).toEqual(
      { foreground: '#4fc1ff' },
    );
    // Plain variable keeps the bare rule.
    expect(resolveSemanticTokenStyle(rules, { type: 'variable' })).toEqual({
      foreground: '#9cdcfe',
    });
    // A style-only wildcard rule merges over the type colour.
    expect(
      resolveSemanticTokenStyle(rules, { type: 'variable', modifiers: ['deprecated'] }),
    ).toEqual({ foreground: '#9cdcfe', strikethrough: true });
    // Language-scoped rule applies only in its language.
    expect(resolveSemanticTokenStyle(rules, { type: 'class', language: 'typescript' })).toEqual({
      foreground: '#4ec9b0',
    });
    expect(resolveSemanticTokenStyle(rules, { type: 'class', language: 'rust' })).toBeNull();
    // Declaration property carries its bold flag.
    expect(
      resolveSemanticTokenStyle(rules, { type: 'property', modifiers: ['declaration'] }),
    ).toEqual({ foreground: '#d7ba7d', bold: true });
    expect(resolveSemanticTokenStyle(rules, { type: 'operator' })).toBeNull();
  });

  test('later rule wins a specificity tie', () => {
    const { rules } = parseSemanticTokenColors({
      semanticTokenColors: { variable: '#111111' },
    });
    const overridden = resolveSemanticTokenCustomizations({
      customizations: { rules: { variable: '#222222' } },
      baseRules: rules,
    });
    expect(resolveSemanticTokenStyle(overridden.rules, { type: 'variable' })).toEqual({
      foreground: '#222222',
    });
  });

  test('semanticTokenColorCustomizations: global, theme scope, ignored scopes', () => {
    const resolved = resolveSemanticTokenCustomizations({
      customizations: {
        enabled: false,
        rules: { variable: '#111111', keyword: '#c586c0' },
        '[Default Dark Modern]': { enabled: true, rules: { variable: '#333333' } },
        '[Default Light Modern]': { rules: { variable: '#eeeeee' } },
      },
      themeId: 'Default Dark Modern',
      themeLabel: 'Dark Modern',
    });
    expect(resolved.enabled).toBe(true);
    expect(resolved.ignoredScopes).toEqual(['Default Light Modern']);
    expect(resolved.invalid).toEqual([]);
    expect(resolveSemanticTokenStyle(resolved.rules, { type: 'variable' })).toEqual({
      foreground: '#333333',
    });
    expect(resolved.vars['--editor-keyword']).toBe('#c586c0');
    // Label form of the scope matches too.
    const byLabel = resolveSemanticTokenCustomizations({
      customizations: { '[Dark Modern]': { rules: { string: '#ce9178' } } },
      themeLabel: 'Dark Modern',
    });
    expect(resolveSemanticTokenStyle(byLabel.rules, { type: 'string' })).toEqual({
      foreground: '#ce9178',
    });
    // Malformed scope keys are named, not applied.
    const malformed = resolveSemanticTokenCustomizations({
      customizations: { '[unclosed': { rules: { string: '#ce9178' } } },
    });
    expect(malformed.rules).toEqual([]);
    expect(malformed.invalid).toContainEqual({
      selector: '[unclosed',
      reason: 'malformed-scope',
    });
  });

  test('Monaco projection keeps strings for colour-only rules', () => {
    const { rules } = parseSemanticTokenColors(THEME);
    const monaco = toMonacoSemanticTokenColors(rules);
    expect(monaco.variable).toBe('#9cdcfe');
    expect(monaco['property.declaration']).toEqual({ foreground: '#d7ba7d', bold: true });
    expect(monaco['*.deprecated']).toEqual({ strikethrough: true });
  });

  test('export emits the semantic fragment and round-trips to the same vars', () => {
    const vars = {
      '--editor-variable': '#9cdcfe',
      '--editor-readonly': '#4fc1ff',
      '--editor-type': '#4ec9b0',
      '--editor-function': '#dcdcaa',
      '--editor-comment': 'oklch(0.7 0.1 140)',
      '--background': '#1f1f1f',
    };
    const exported = exportSemanticTokenColors(vars);
    expect(exported.document.semanticHighlighting).toBe(true);
    expect(exported.document.semanticTokenColors.variable).toBe('#9cdcfe');
    expect(exported.document.semanticTokenColors['variable.readonly']).toBe('#4fc1ff');
    // Types sharing one var each emit it.
    for (const selector of ['class', 'interface', 'struct', 'type']) {
      expect(exported.document.semanticTokenColors[selector]).toBe('#4ec9b0');
    }
    expect(exported.document.semanticTokenColors.function).toBe('#dcdcaa');
    expect(exported.document.semanticTokenColors.method).toBe('#dcdcaa');
    // Non-hex mapped vars are named, unmapped vars are not noise.
    expect(exported.skipped).toEqual([{ var: '--editor-comment', reason: 'not-hex' }]);
    const reparsed = parseSemanticTokenColors(exported.document);
    expect(reparsed.invalid).toEqual([]);
    expect(reparsed.vars['--editor-variable']).toBe('#9cdcfe');
    expect(reparsed.vars['--editor-readonly']).toBe('#4fc1ff');
    expect(reparsed.vars['--editor-type']).toBe('#4ec9b0');
    expect(reparsed.vars['--editor-function']).toBe('#dcdcaa');
  });
});
