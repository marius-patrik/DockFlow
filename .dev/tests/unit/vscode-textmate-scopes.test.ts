import { describe, expect, test } from 'bun:test';
import {
  matchScopeSelector,
  parseScopeSelector,
  resolveTokenStyle,
  type TextmateTokenRule,
} from '../../../packages/client/src/lib/vscode-textmate-scopes';

const STACK = ['source.ts', 'meta.function.ts', 'string.quoted.double.ts'];

describe('VS Code TextMate scope selectors (parity §17)', () => {
  test('atom matches itself and dotted extensions, not siblings', () => {
    expect(matchScopeSelector('string', STACK)).not.toBeNull();
    expect(matchScopeSelector('string.quoted.double.ts', STACK)).not.toBeNull();
    expect(matchScopeSelector('string.quoted.single', STACK)).toBeNull();
    expect(matchScopeSelector('strin', STACK)).toBeNull();
    expect(matchScopeSelector('source.js', STACK)).toBeNull();
  });

  test('descendant chain needs increasing stack positions', () => {
    expect(matchScopeSelector('source.ts string', STACK)).not.toBeNull();
    expect(matchScopeSelector('string source.ts', STACK)).toBeNull();
    expect(matchScopeSelector('meta.function string.quoted', STACK)).not.toBeNull();
  });

  test('comma alternatives and array scopes take the best match', () => {
    const match = matchScopeSelector(['comment', 'string.quoted'], STACK);
    expect(match?.selector).toBe('string.quoted');
    expect(matchScopeSelector('comment, keyword', STACK)).toBeNull();
  });

  test('exclusion vetoes an otherwise matching selector', () => {
    expect(matchScopeSelector('string - string.quoted.double', STACK)).toBeNull();
    expect(matchScopeSelector('string - string.quoted.single', STACK)).not.toBeNull();
    expect(matchScopeSelector('string - meta.function', STACK)).toBeNull();
  });

  test('malformed selectors are named, valid alternatives survive', () => {
    const parsed = parseScopeSelector('string, bad..atom, , keyword');
    expect(parsed.alternatives.map((entry) => entry.raw)).toEqual(['string', 'keyword']);
    expect(parsed.issues.map((issue) => issue.code)).toEqual([
      'invalid-selector',
      'invalid-selector',
    ]);
    expect(parseScopeSelector('*').issues[0]?.detail).toContain('"*"');
  });

  test('deeper and more specific matches outrank broader ones', () => {
    const rules: TextmateTokenRule[] = [
      { scope: 'string.quoted.double.ts', settings: { foreground: '#111111' } },
      { scope: 'string', settings: { foreground: '#222222' } },
      { scope: 'source.ts', settings: { foreground: '#333333' } },
      { scope: 'meta.function string.quoted', settings: { foreground: '#444444' } },
    ];
    const resolved = resolveTokenStyle(rules, STACK);
    // Same deepest atom: more segments (rule 0) beats descendant rule 3.
    expect(resolved.foreground).toBe('#111111');
    expect(resolved.sources.foreground).toBe(0);
    expect(resolved.matched.map((entry) => entry.ruleIndex)).toEqual([2, 1, 3, 0]);
  });

  test('descendant ancestor breaks ties between equal atoms', () => {
    const rules: TextmateTokenRule[] = [
      { scope: 'string', settings: { foreground: '#111111' } },
      { scope: 'meta.function string', settings: { foreground: '#222222' } },
    ];
    expect(resolveTokenStyle(rules, STACK).foreground).toBe('#222222');
    // Outside a function the descendant rule stops applying.
    expect(resolveTokenStyle(rules, ['source.ts', 'string.quoted.ts']).foreground).toBe('#111111');
  });

  test('later rule wins an exact tie; global rule is the floor', () => {
    const rules: TextmateTokenRule[] = [
      { settings: { foreground: '#aaaaaa', fontStyle: 'italic' } },
      { scope: 'string', settings: { foreground: '#111111' } },
      { scope: 'string', settings: { foreground: '#222222' } },
    ];
    const resolved = resolveTokenStyle(rules, STACK);
    expect(resolved.foreground).toBe('#222222');
    expect(resolved.fontStyle).toEqual(['italic']);
    expect(resolved.sources).toEqual({ foreground: 2, background: null, fontStyle: 0 });
    const unmatched = resolveTokenStyle(rules, ['source.ts', 'keyword.control.ts']);
    expect(unmatched.foreground).toBe('#aaaaaa');
    expect(unmatched.matched).toEqual([]);
  });

  test('properties cascade independently; empty fontStyle resets', () => {
    const rules: TextmateTokenRule[] = [
      { scope: 'string', settings: { foreground: '#111111', fontStyle: 'italic bold' } },
      { scope: 'string.quoted', settings: { background: '#222222', fontStyle: '' } },
    ];
    const resolved = resolveTokenStyle(rules, STACK);
    expect(resolved.foreground).toBe('#111111');
    expect(resolved.background).toBe('#222222');
    expect(resolved.fontStyle).toEqual([]);
    expect(resolved.sources.fontStyle).toBe(1);
  });

  test('invalid colour and fontStyle are named and skipped, not guessed', () => {
    const rules: TextmateTokenRule[] = [
      { scope: 'string', settings: { foreground: '#111111', fontStyle: 'italic' } },
      {
        scope: 'string.quoted',
        settings: { foreground: 'red', background: '#12', fontStyle: 'blink' },
      },
    ];
    const resolved = resolveTokenStyle(rules, STACK);
    expect(resolved.foreground).toBe('#111111');
    expect(resolved.background).toBeNull();
    expect(resolved.fontStyle).toEqual(['italic']);
    expect(resolved.issues.map((issue) => issue.code)).toEqual([
      'invalid-colour',
      'invalid-colour',
      'invalid-font-style',
    ]);
  });

  test('alpha hex and duplicate fontStyle tokens normalise', () => {
    const resolved = resolveTokenStyle(
      [
        {
          scope: 'string',
          settings: { foreground: '#11223344', fontStyle: 'bold bold underline' },
        },
      ],
      STACK,
    );
    expect(resolved.foreground).toBe('#11223344');
    expect(resolved.fontStyle).toEqual(['bold', 'underline']);
    expect(resolved.issues).toEqual([]);
  });

  test('bad scope-stack entries are named and ignored for matching', () => {
    const resolved = resolveTokenStyle(
      [{ scope: 'string', settings: { foreground: '#111111' } }],
      ['source.ts', 'not a scope', 'string.quoted.ts'],
    );
    expect(resolved.foreground).toBe('#111111');
    expect(resolved.issues).toEqual([
      { code: 'invalid-scope-stack', detail: 'scope "not a scope" is not a dotted scope' },
    ]);
  });

  test('empty stack resolves only the global rule', () => {
    const resolved = resolveTokenStyle(
      [
        { settings: { foreground: '#aaaaaa' } },
        { scope: 'string', settings: { foreground: '#111111' } },
      ],
      [],
    );
    expect(resolved.foreground).toBe('#aaaaaa');
    expect(resolved.matched).toEqual([]);
  });
});
