import { describe, expect, test } from 'bun:test';
import { exportLanguagePack } from '../../../packages/client/src/lib/language-pack/export-language-pack';
import { importLanguagePack } from '../../../packages/client/src/lib/language-pack/import-language-pack';
import { installLanguagePack } from '../../../packages/client/src/lib/language-pack/install-language-pack';
import type { LanguagePack } from '../../../packages/client/src/lib/language-pack/language-pack-types';
import { loadLanguagePacks } from '../../../packages/client/src/lib/language-pack/load-language-packs';
import { resolvePackDirection } from '../../../packages/client/src/lib/language-pack/resolve-pack-direction';
import { validateLanguagePack } from '../../../packages/client/src/lib/language-pack/validate-language-pack';
import { localeDirection } from '../../../packages/client/src/lib/layout-direction/locale-direction';
import { resolveLayoutDirection } from '../../../packages/client/src/lib/layout-direction/resolve-layout-direction';
import { applyHtmlDirection } from '../../../packages/lib/src/layout-direction/apply-html-direction';
import { convertPhysicalUtilities, isExempt } from '../../scripts/rtl-logical-codemod';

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

describe('live RTL pack check: install, switch, mirror, switch back', () => {
  test('an installed rtl pack flips html dir live; ltr pack and user setting win in order', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    const element = { lang: 'en', dir: 'ltr', dataset: {} as Record<string, string | undefined> };

    installLanguagePack(pack('ar', 'rtl'), storage);
    expect(applyHtmlDirection(element, 'ar', loadLanguagePacks(storage))).toBe('rtl');
    expect(element).toMatchObject({ lang: 'ar', dir: 'rtl' });

    // A later transliterated pack declaring ltr serves the same language.
    installLanguagePack(pack('ar', 'ltr'), storage);
    expect(applyHtmlDirection(element, 'ar', loadLanguagePacks(storage))).toBe('ltr');
    expect(element.dir).toBe('ltr');

    // Explicit user setting overrides the pack, and clearing it
    // returns to pack/locale derivation on the next switch.
    expect(applyHtmlDirection(element, 'ar', loadLanguagePacks(storage), 'rtl')).toBe('rtl');
    expect(element.dataset.layoutDirectionOverride).toBe('rtl');
    expect(applyHtmlDirection(element, 'cs', loadLanguagePacks(storage), 'auto')).toBe('ltr');
    expect(element).toMatchObject({ lang: 'cs', dir: 'ltr' });
    expect(element.dataset.layoutDirectionOverride).toBeUndefined();
  });
});

describe('rtl logical codemod', () => {
  test('convertible utilities become logical, prose and ids stay', () => {
    expect(
      convertPhysicalUtilities(
        'ml-auto mr-1 pl-8 pr-2 text-left text-right border-l border-r-2 rounded-l-md hover:pl-3',
        false,
      ),
    ).toBe(
      'ms-auto me-1 ps-8 pe-2 text-start text-end border-s border-e-2 rounded-s-md hover:ps-3',
    );
    expect(convertPhysicalUtilities('right-click pr-base left-to-right border-border', true)).toBe(
      'right-click pr-base left-to-right border-border',
    );
    expect(convertPhysicalUtilities('left-2 right-3 -left-1', true)).toBe('start-2 end-3 -start-1');
    expect(convertPhysicalUtilities('left-1/2', false)).toBe('left-1/2');
  });

  test('intentional-physical surfaces are exempt by name', () => {
    expect(isExempt('packages/client/src/components/hairline/timeline.tsx')).toBe(true);
    expect(isExempt('packages/client/src/components/agent/markdown.tsx')).toBe(true);
    expect(isExempt('packages/client/src/components/ui/sheet.tsx')).toBe(true);
    expect(isExempt('plugins/terminal/components/TerminalPanel.tsx')).toBe(false);
  });
});
