import { describe, expect, test } from 'bun:test';
import { exportLanguagePack } from '../../../packages/client/src/lib/language-pack/export-language-pack';
import { importLanguagePack } from '../../../packages/client/src/lib/language-pack/import-language-pack';
import type { LanguagePack } from '../../../packages/client/src/lib/language-pack/language-pack-types';
import { resolvePackDirection } from '../../../packages/client/src/lib/language-pack/resolve-pack-direction';
import { validateLanguagePack } from '../../../packages/client/src/lib/language-pack/validate-language-pack';
import {
  localeDirection,
  resolveLayoutDirection,
} from '../../../packages/client/src/lib/layout-direction/resolve-layout-direction';

function pack(
  languageId: string,
  direction?: 'ltr' | 'rtl',
  overrides: Partial<LanguagePack> = {},
): LanguagePack {
  return {
    manifest: {
      name: `dockflow-language-pack-${languageId}`,
      publisher: 'dockflow',
      version: '1.0.0',
      categories: ['Language Packs'],
      contributes: {
        localizations: [
          {
            languageId,
            languageName: languageId,
            localizedLanguageName: languageId,
            translations: [
              { id: 'dockflow.dockflow', path: `./translations/${languageId}.i18n.json` },
            ],
          },
        ],
      },
      ...(direction ? { dockflow: { localization: { formatVersion: 1, direction } } } : {}),
    },
    messages: { [languageId]: { 'language.title': 'Language' } },
    messageFormat: 'vscode',
    source: 'test',
    installedAt: 1,
    enabled: true,
    ...overrides,
  };
}

describe('locale direction derivation (plan §3/§8.4)', () => {
  test('right-to-left languages mirror, shipped locales stay ltr', () => {
    for (const locale of ['ar', 'ar-EG', 'he', 'fa', 'ur', 'yi', 'ckb', 'dv']) {
      expect(localeDirection(locale)).toBe('rtl');
    }
    for (const locale of ['en', 'cs', 'sk', 'en-GB', 'cs-CZ']) {
      expect(localeDirection(locale)).toBe('ltr');
    }
  });

  test('an explicit script subtag decides in both directions', () => {
    expect(localeDirection('az-Arab')).toBe('rtl');
    expect(localeDirection('pa-Arab')).toBe('rtl');
    expect(localeDirection('ha-Arab')).toBe('rtl');
    expect(localeDirection('ar-Latn')).toBe('ltr');
    expect(localeDirection('ku-Latn')).toBe('ltr');
    expect(localeDirection('ku')).toBe('ltr');
  });

  test('every right-to-left script subtag mirrors, not just the common ones', () => {
    for (const locale of [
      'und-Adlm',
      'und-Armi',
      'und-Chrs',
      'und-Elym',
      'und-Hatr',
      'und-Hung',
      'und-Mani',
      'und-Mend',
      'und-Merc',
      'und-Narb',
      'und-Orkh',
      'und-Ougr',
      'und-Phli',
      'und-Phlp',
      'und-Phnx',
      'und-Prti',
      'und-Sarb',
      'und-Sogd',
    ]) {
      expect(localeDirection(locale)).toBe('rtl');
    }
    for (const locale of ['syr', 'prs', 'pnb', 'rhg']) {
      expect(localeDirection(locale)).toBe('rtl');
    }
  });

  test('junk input resolves ltr', () => {
    for (const locale of ['', '  ', undefined, null, 42, {}]) {
      expect(localeDirection(locale)).toBe('ltr');
    }
  });
});

describe('direction precedence: setting, then pack, then locale', () => {
  test('pack declaration wins over the locale derivation', () => {
    expect(resolveLayoutDirection('auto', 'ar', 'ltr')).toBe('ltr');
    expect(resolveLayoutDirection('auto', 'cs', 'rtl')).toBe('rtl');
    expect(resolveLayoutDirection(undefined, 'he', undefined)).toBe('rtl');
  });

  test('explicit user setting wins over pack and locale', () => {
    expect(resolveLayoutDirection('ltr', 'ar', 'rtl')).toBe('ltr');
    expect(resolveLayoutDirection('rtl', 'en', 'ltr')).toBe('rtl');
  });
});

describe('resolvePackDirection layering', () => {
  test('serving pack declaration resolves by exact id and primary subtag', () => {
    expect(resolvePackDirection([pack('ar', 'rtl')], 'ar')).toBe('rtl');
    expect(resolvePackDirection([pack('ar', 'rtl')], 'ar-EG')).toBe('rtl');
    expect(resolvePackDirection([pack('ar-EG', 'ltr')], 'ar')).toBe('ltr');
  });

  test('later packs win, disabled and undeclared packs pass through', () => {
    const packs = [pack('ar', 'rtl'), pack('ar', 'ltr')];
    expect(resolvePackDirection(packs, 'ar')).toBe('ltr');
    expect(resolvePackDirection([pack('ar', 'rtl', { enabled: false })], 'ar')).toBeUndefined();
    expect(resolvePackDirection([pack('ar')], 'ar')).toBeUndefined();
    expect(resolvePackDirection([pack('cs', 'rtl')], 'ar')).toBeUndefined();
  });
});

describe('pack direction validation and export', () => {
  test('a declared direction validates, an unknown value is refused', () => {
    expect(validateLanguagePack(pack('ar', 'rtl')).ok).toBe(true);
    const junk = pack('ar');
    junk.manifest.dockflow = {
      localization: { direction: 'sideways' as 'ltr' },
    };
    const result = validateLanguagePack(junk);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('direction');
  });

  test('export stamps the derived direction and round-trips it', async () => {
    const exported = exportLanguagePack(pack('ar'));
    const reimported = await importLanguagePack(exported, 'round-trip.vsix');
    expect(reimported.manifest.dockflow?.localization?.direction).toBe('rtl');
  });

  test('export preserves a declared direction over the derivation', async () => {
    const exported = exportLanguagePack(pack('ar', 'ltr'));
    const reimported = await importLanguagePack(exported, 'round-trip.vsix');
    expect(reimported.manifest.dockflow?.localization?.direction).toBe('ltr');
  });
});
