import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { associatedLanguage } from '@/lib/workbench-options/match-file-associations-associated-language';
import { parseFileAssociations } from '@/lib/workbench-options/match-file-associations-parse-file-associations';
import { resolveFilesEncoding } from '@/lib/workbench-options/resolve-files-encoding';
import { resolveAutofetchPeriodMs } from '@/lib/workbench-options/resolve-git-autofetch';
import { resolveShowTabs } from '@/lib/workbench-options/resolve-show-tabs';
import { resolveTitleBarStyle } from '@/lib/workbench-options/resolve-title-bar-style';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaYaml from '../../../settings.yaml';

const schema = parseYaml<{
  sections: { fields: { key: string; default: unknown }[] }[];
}>(schemaYaml);

describe('parseFileAssociations', () => {
  test('text format, junk and unknown languages dropped', () => {
    expect(
      parseFileAssociations(
        '*.foo: json; **/Dockerfile.*: dockerfile;; junk; : json; *.h: nope; *.x:',
      ),
    ).toEqual([
      { pattern: '*.foo', language: 'json' },
      { pattern: '**/Dockerfile.*', language: 'dockerfile' },
    ]);
  });

  test('JSON object string and object value accepted, junk rejected', () => {
    expect(parseFileAssociations('{"*.foo":"json"}')).toEqual([
      { pattern: '*.foo', language: 'json' },
    ]);
    expect(parseFileAssociations({ '*.foo': 'json', '*.bar': 3 })).toEqual([
      { pattern: '*.foo', language: 'json' },
    ]);
    expect(parseFileAssociations('{nope')).toEqual([]);
    expect(parseFileAssociations(42)).toEqual([]);
    expect(parseFileAssociations('')).toEqual([]);
  });
});

describe('associatedLanguage', () => {
  const associations = parseFileAssociations(
    '*.foo: json; packages/client/src/*.gen.ts: plaintext; **/Dockerfile.*: dockerfile; *.foo: yaml',
  );

  test('basename pattern matches at any depth, later entry wins', () => {
    expect(associatedLanguage('a/b/config.foo', associations)).toBe('yaml');
    expect(associatedLanguage('config.foo', associations)).toBe('yaml');
  });

  test('path pattern matches with implied **/ prefix, segment-local *', () => {
    expect(associatedLanguage('packages/client/src/app.gen.ts', associations)).toBe('plaintext');
    expect(associatedLanguage('pkg/packages/client/src/app.gen.ts', associations)).toBe(
      'plaintext',
    );
    expect(associatedLanguage('packages/client/src/deep/app.gen.ts', associations)).toBeNull();
  });

  test('** pattern and no match', () => {
    expect(associatedLanguage('ops/Dockerfile.dev', associations)).toBe('dockerfile');
    expect(associatedLanguage('Dockerfile.dev', associations)).toBe('dockerfile');
    expect(associatedLanguage('packages/client/src/app.ts', associations)).toBeNull();
    expect(associatedLanguage('', associations)).toBeNull();
    expect(associatedLanguage('packages/client/src/app.ts', [])).toBeNull();
  });
});

describe('settings batch 2 resolvers', () => {
  test('files.encoding', () => {
    expect(resolveFilesEncoding('utf16le')).toBe('utf16le');
    expect(resolveFilesEncoding('windows1250')).toBe('windows1250');
    expect(resolveFilesEncoding('utf-8')).toBe('utf8');
    expect(resolveFilesEncoding(undefined)).toBe('utf8');
    expect(resolveFilesEncoding(42)).toBe('utf8');
  });

  test('window.titleBarStyle', () => {
    expect(resolveTitleBarStyle('native')).toBe('native');
    expect(resolveTitleBarStyle('custom')).toBe('custom');
    expect(resolveTitleBarStyle('junk')).toBe('custom');
    expect(resolveTitleBarStyle(undefined)).toBe('custom');
  });

  test('workbench.editor.showTabs', () => {
    expect(resolveShowTabs('single')).toBe('single');
    expect(resolveShowTabs('none')).toBe('none');
    expect(resolveShowTabs('multiple')).toBe('multiple');
    expect(resolveShowTabs(true)).toBe('multiple');
    expect(resolveShowTabs(undefined)).toBe('multiple');
  });

  test('git.autofetchPeriod clamps to 30-3600s', () => {
    expect(resolveAutofetchPeriodMs(180)).toBe(180_000);
    expect(resolveAutofetchPeriodMs(5)).toBe(30_000);
    expect(resolveAutofetchPeriodMs(99_999)).toBe(3_600_000);
    expect(resolveAutofetchPeriodMs('180')).toBe(180_000);
    expect(resolveAutofetchPeriodMs(Number.NaN)).toBe(180_000);
  });
});

describe('settings batch 2 contract', () => {
  const keys = [
    'files.associations',
    'files.encoding',
    'window.titleBarStyle',
    'workbench.editor.showTabs',
    'git.autofetch',
    'git.autofetchPeriod',
  ];
  test('schema field, default, theme-managed, workspace key', () => {
    const sections = schema.sections;
    const schemaKeys = new Set(sections.flatMap((s) => s.fields.map((f) => f.key)));
    for (const key of keys) {
      expect(schemaKeys.has(key)).toBe(true);
      expect(key in SETTING_DEFAULTS).toBe(true);
      expect(THEME_MANAGED_KEYS).toContain(key);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
    }
    expect(SETTING_DEFAULTS['files.associations']).toBe('');
    expect(SETTING_DEFAULTS['files.encoding']).toBe('utf8');
    expect(SETTING_DEFAULTS['window.titleBarStyle']).toBe('custom');
    expect(SETTING_DEFAULTS['workbench.editor.showTabs']).toBe('multiple');
    expect(SETTING_DEFAULTS['git.autofetch']).toBe(false);
    expect(SETTING_DEFAULTS['git.autofetchPeriod']).toBe(180);
  });
});
