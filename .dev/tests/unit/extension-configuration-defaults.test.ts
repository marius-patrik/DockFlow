import { describe, expect, test } from 'bun:test';
import { cloneJsonValue } from '../../../packages/client/src/lib/extension-configuration-defaults/clone-json-value';
import { mergeConfigurationDefaults } from '../../../packages/client/src/lib/extension-configuration-defaults/merge-configuration-defaults';
import { parseConfigurationDefaults } from '../../../packages/client/src/lib/extension-configuration-defaults/parse-configuration-defaults';
import { resolveConfigurationDefault } from '../../../packages/client/src/lib/extension-configuration-defaults/resolve-configuration-default';
import { resolveEffectiveSetting } from '../../../packages/client/src/lib/extension-configuration-defaults/resolve-effective-setting';
import { serializeConfigurationDefaults } from '../../../packages/client/src/lib/extension-configuration-defaults/serialize-configuration-defaults';

const extA = parseConfigurationDefaults(
  {
    'editor.tabSize': 2,
    'editor.wordWrap': 'off',
    '[markdown]': { 'editor.wordWrap': 'on', 'editor.quickSuggestions': { comments: false } },
  },
  'pub.a',
);
const extB = parseConfigurationDefaults(
  { 'editor.tabSize': 4, 'editor.wordWrap': 'off', '[markdown]': { 'editor.wordWrap': 'bounded' } },
  'pub.b',
);

describe('parseConfigurationDefaults', () => {
  test('plain and language-scoped entries parse clean', () => {
    expect(extA.errors).toEqual([]);
    expect(extA.entries).toHaveLength(4);
    expect(extA.entries.find((e) => e.languageId === 'markdown')?.settingId).toBe(
      'editor.wordWrap',
    );
  });

  test('absent contribution is empty, non-object is refused', () => {
    expect(parseConfigurationDefaults(undefined, 'pub.a').entries).toEqual([]);
    expect(parseConfigurationDefaults([1], 'pub.a').errors).toHaveLength(1);
    expect(parseConfigurationDefaults({}, ' ').errors).toContain('extensionId is required');
  });

  test('malformed entries refused by name, valid siblings kept', () => {
    const parsed = parseConfigurationDefaults(
      {
        'editor.tabSize': 2,
        'not a setting!': 1,
        'editor.fontSize': Number.NaN,
        'editor.fontFamily': () => 'x',
        '[markdown]': { '[nested]': {}, 'editor.wordWrap': 'on' },
        '[bad lang]': { 'editor.tabSize': 8 },
        '[python]': 'nope',
        '[empty]': {},
      },
      'pub.a',
    );
    expect(parsed.entries.map((e) => e.settingId).sort()).toEqual([
      'editor.tabSize',
      'editor.wordWrap',
    ]);
    expect(parsed.errors.join('\n')).toContain('not a valid setting id');
    expect(parsed.errors.join('\n')).toContain('not a JSON value');
    expect(parsed.errors.join('\n')).toContain('do not nest');
    expect(parsed.errors.join('\n')).toContain('not a valid language block');
    expect(parsed.warnings).toContain('[empty] block is empty');
  });

  test('prototype-polluting keys refused, values deep-cloned', () => {
    const hostile = JSON.parse('{"__proto__":{"polluted":true},"editor.rulers":[80]}') as unknown;
    const parsed = parseConfigurationDefaults(hostile, 'pub.a');
    expect(parsed.entries.map((e) => e.settingId)).toEqual(['editor.rulers']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const source = { 'editor.quickSuggestions': { comments: true } };
    const cloned = parseConfigurationDefaults(source, 'pub.a');
    source['editor.quickSuggestions'].comments = false;
    expect(cloned.entries[0]?.value).toEqual({ comments: true });
  });
});

describe('cloneJsonValue', () => {
  test('accepts JSON, refuses functions, dates, non-finite and nested junk', () => {
    expect(cloneJsonValue({ a: [1, 'x', null, true] })).toEqual({ a: [1, 'x', null, true] });
    expect(cloneJsonValue(undefined)).toBeUndefined();
    expect(cloneJsonValue(() => 1)).toBeUndefined();
    expect(cloneJsonValue(new Date(0))).toBeUndefined();
    expect(cloneJsonValue(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(cloneJsonValue({ a: undefined })).toBeUndefined();
  });
});

describe('mergeConfigurationDefaults', () => {
  test('later extension wins; differing overrides named, agreement is not a conflict', () => {
    const merged = mergeConfigurationDefaults([extA, extB]);
    expect(resolveConfigurationDefault(merged, 'editor.tabSize')?.value).toBe(4);
    expect(resolveConfigurationDefault(merged, 'editor.wordWrap', 'markdown')?.value).toBe(
      'bounded',
    );
    expect(merged.conflicts).toEqual([
      {
        settingId: 'editor.tabSize',
        winnerExtensionId: 'pub.b',
        overriddenExtensionIds: ['pub.a'],
      },
      {
        settingId: 'editor.wordWrap',
        languageId: 'markdown',
        winnerExtensionId: 'pub.b',
        overriddenExtensionIds: ['pub.a'],
      },
    ]);
  });

  test('language default beats plain, plain is the fallback, unknown is undefined', () => {
    const merged = mergeConfigurationDefaults([extA]);
    expect(resolveConfigurationDefault(merged, 'editor.wordWrap', 'markdown')?.value).toBe('on');
    expect(resolveConfigurationDefault(merged, 'editor.wordWrap', 'python')?.value).toBe('off');
    expect(resolveConfigurationDefault(merged, 'editor.nope')).toBeUndefined();
  });

  test('serialize round-trips through parse', () => {
    const merged = mergeConfigurationDefaults([extA, extB]);
    const serialized = serializeConfigurationDefaults(merged);
    const reparsed = parseConfigurationDefaults(serialized, 'pub.merged');
    expect(reparsed.errors).toEqual([]);
    const remerged = mergeConfigurationDefaults([reparsed]);
    expect(remerged.entries.map(({ extensionId: _id, ...rest }) => rest)).toEqual(
      merged.entries.map(({ extensionId: _id, ...rest }) => rest),
    );
  });
});

describe('resolveEffectiveSetting', () => {
  const merged = mergeConfigurationDefaults([extA]);

  test('precedence: user-language > user > extension-language > extension > builtin', () => {
    const base = { languageId: 'markdown', builtinDefault: 'builtin' as const };
    expect(resolveEffectiveSetting(merged, 'editor.wordWrap', base)).toEqual({
      value: 'on',
      source: 'extension-language-default',
      extensionId: 'pub.a',
    });
    expect(
      resolveEffectiveSetting(merged, 'editor.wordWrap', {
        ...base,
        userSettings: { 'editor.wordWrap': 'user' },
      })?.source,
    ).toBe('user');
    expect(
      resolveEffectiveSetting(merged, 'editor.wordWrap', {
        ...base,
        userSettings: { 'editor.wordWrap': 'user' },
        userLanguageSettings: { 'editor.wordWrap': 'user-lang' },
      }),
    ).toEqual({ value: 'user-lang', source: 'user-language' });
    expect(resolveEffectiveSetting(merged, 'editor.unknown', base)).toEqual({
      value: 'builtin',
      source: 'builtin-default',
    });
    expect(resolveEffectiveSetting(merged, 'editor.unknown')).toBeUndefined();
  });

  test('null user value counts as set; non-JSON user value falls through', () => {
    expect(
      resolveEffectiveSetting(merged, 'editor.wordWrap', {
        userSettings: { 'editor.wordWrap': null },
      }),
    ).toEqual({ value: null, source: 'user' });
    expect(
      resolveEffectiveSetting(merged, 'editor.tabSize', {
        userSettings: { 'editor.tabSize': () => 9 },
      })?.value,
    ).toBe(2);
  });
});
