import { describe, expect, test } from 'bun:test';
import { createInstance } from 'i18next';
import { exportLanguagePack } from '../../../packages/client/src/lib/language-pack/export-language-pack';
import {
  languageFallbackChain,
  matchPreferredLanguage,
  truncateLanguageId,
} from '../../../packages/client/src/lib/language-pack/fallback-chain';
import { importLanguagePack } from '../../../packages/client/src/lib/language-pack/import-language-pack';
import {
  installLanguagePack,
  loadLanguagePacks,
  resolvePackMessage,
  setLanguagePackEnabled,
} from '../../../packages/client/src/lib/language-pack/language-pack-registry';
import type { LanguagePack } from '../../../packages/client/src/lib/language-pack/language-pack-types';
import { packResourceBundle } from '../../../packages/client/src/lib/language-pack/pack-resource-bundle';
import { renderIcuPackMessage } from '../../../packages/client/src/lib/language-pack/render-icu-pack-message';
import { sourceCatalogueOptions } from '../../../packages/client/src/lib/language-pack/source-catalogue-options';
import { validateLanguagePack } from '../../../packages/client/src/lib/language-pack/validate-language-pack';
import { unzipFiles } from '../../../packages/client/src/lib/unzip-files';
import { zipFiles } from '../../../packages/client/src/lib/zip-files';

function pack(overrides: Partial<LanguagePack> = {}): LanguagePack {
  return {
    manifest: {
      name: 'dockflow-language-pack-sk',
      publisher: 'dockflow',
      version: '1.0.0',
      categories: ['Language Packs'],
      contributes: {
        localizations: [
          {
            languageId: 'sk',
            languageName: 'Slovak',
            localizedLanguageName: 'Slovenčina',
            translations: [{ id: 'dockflow.dockflow', path: './translations/sk.i18n.json' }],
          },
        ],
      },
      dockflow: { localization: { formatVersion: 1, fallback: ['cs'] } },
    },
    messages: { sk: { 'language.title': 'Jazyk' }, cs: { 'music.queue': 'Fronta' } },
    messageFormat: 'vscode',
    source: 'test',
    installedAt: 1,
    enabled: true,
    ...overrides,
  };
}

describe('fallback chain and discovery (row 86)', () => {
  test('truncation, declared fallback, English last', () => {
    expect(truncateLanguageId('zh-Hant-TW')).toEqual(['zh-Hant-TW', 'zh-Hant', 'zh']);
    expect(languageFallbackChain('sk-SK', [pack()])).toEqual(['sk-SK', 'sk', 'cs', 'en']);
    expect(languageFallbackChain('de-DE')).toEqual(['de-DE', 'de', 'en']);
  });

  test('resolution walks the chain; exact language beats fallback pack order', () => {
    expect(resolvePackMessage([pack()], 'sk-SK', 'music.queue')?.locale).toBe('cs');
    expect(resolvePackMessage([pack()], 'sk', 'language.title')?.message).toBe('Jazyk');
    expect(resolvePackMessage([pack()], 'sk', 'missing.key')).toBeNull();
    // Exact language beats fallback even when the fallback pack is
    // later in layering order; within one language step, later wins.
    const exact = pack({ messages: { sk: { 'language.title': 'Jazyk (sk)' } } });
    const fallbackLater = pack({
      messages: { cs: { 'language.title': 'Jazyk (cs)' } },
    });
    expect(resolvePackMessage([exact, fallbackLater], 'sk', 'language.title')?.message).toBe(
      'Jazyk (sk)',
    );
    const exactLater = pack({ messages: { sk: { 'language.title': 'Jazyk (sk 2)' } } });
    expect(resolvePackMessage([exact, exactLater], 'sk', 'language.title')?.message).toBe(
      'Jazyk (sk 2)',
    );
  });

  test('discovery matches preferred list against installed languages', () => {
    expect(matchPreferredLanguage(['de-DE', 'sk-SK'], ['en', 'cs', 'sk'])).toBe('sk');
    expect(matchPreferredLanguage(['pt-BR'], ['en', 'pt'])).toBe('pt');
    expect(matchPreferredLanguage(['fr'], ['en'])).toBeUndefined();
  });

  test('enable/disable without removal', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    installLanguagePack(pack(), storage);
    const off = setLanguagePackEnabled('dockflow.dockflow-language-pack-sk', false, storage);
    expect(off[0]?.enabled).toBe(false);
    expect(resolvePackMessage(loadLanguagePacks(storage), 'sk', 'language.title')).toBeNull();
  });
});

describe('payload formats (row 85)', () => {
  test('suffix plural keys map to i18next plural suffixes', () => {
    const bundle = packResourceBundle(
      pack({
        messages: {
          cs: {
            'music.queue.count#one': '{count} skladba',
            'music.queue.count#few': '{count} skladby',
            'music.queue.count#other': '{count} skladeb',
          },
        },
      }),
      'cs',
    );
    expect(bundle).toEqual({
      music: {
        queue: {
          count_one: '{{count}} skladba',
          count_few: '{{count}} skladby',
          count_other: '{{count}} skladeb',
        },
      },
    });
  });

  test('CS plural forms render 1 / 2-4 / 5+ through i18next count', async () => {
    const bundle = packResourceBundle(
      pack({
        messages: {
          cs: {
            'music.queue.count#one': '{count} skladba',
            'music.queue.count#few': '{count} skladby',
            'music.queue.count#other': '{count} skladeb',
          },
        },
      }),
      'cs',
    );
    const instance = createInstance();
    await instance.init({ lng: 'cs', resources: { cs: { translation: bundle } } });
    expect(instance.t('music.queue.count', { count: 1 })).toBe('1 skladba');
    expect(instance.t('music.queue.count', { count: 3 })).toBe('3 skladby');
    expect(instance.t('music.queue.count', { count: 5 })).toBe('5 skladeb');
  });

  test('source catalogue options carry keys, texts and the reverse map', async () => {
    const options = await sourceCatalogueOptions();
    expect(options.catalogueKeys).toContain('languageMenu.enablePack');
    expect(options.catalogueMessages?.['languageMenu.enablePack']).toBe('Enable {{name}}');
    expect(options.sourceCatalogue?.['Enable {{name}}']).toBe('languageMenu.enablePack');
  });

  test('ICU packs register raw and render through the post-processor path', () => {
    const icu = pack({
      messageFormat: 'icu',
      messages: {
        sk: {
          'music.queue.count':
            '{count, plural, one {# skladba} few {# skladby} other {# skladieb}}',
        },
      },
    });
    expect(packResourceBundle(icu, 'sk')).toEqual({
      music: { queue: { count: icu.messages.sk?.['music.queue.count'] } },
    });
    expect(renderIcuPackMessage([icu], 'sk-SK', 'music.queue.count', { count: 3 })).toBe(
      '3 skladby',
    );
    expect(renderIcuPackMessage([icu], 'sk', 'other.key', {})).toBeNull();
    // Missing value under the throw default degrades, never crashes.
    expect(renderIcuPackMessage([icu], 'sk', 'music.queue.count', {})).toContain('skladieb');
  });

  test('placeholder mismatch against the catalogue is an error', () => {
    const bad = pack({ messages: { sk: { 'language.current': 'Aktuálny jazyk: {meno}' } } });
    const result = validateLanguagePack(bad, [], {
      'language.current': 'Current language: {{name}}',
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('sk:language.current: placeholders');
    const good = pack({ messages: { sk: { 'language.current': 'Aktuálny jazyk: {name}' } } });
    expect(
      validateLanguagePack(good, [], { 'language.current': 'Current language: {{name}}' }).ok,
    ).toBe(true);
  });
});

describe('distribution interop (row 86)', () => {
  test('duplicate JSON keys are refused at any level', async () => {
    const blob = new Blob(['{"contents":{"dockflow/shell":{"a.b":"1","a.b":"2"}}}']);
    await expect(importLanguagePack(blob, 'override.cs.i18n.json')).rejects.toThrow(
      'duplicate key',
    );
    // Same key in sibling objects is fine.
    const ok = new Blob([
      '{"contents":{"dockflow/shell":{"a.b":"1"},"dockflow/music":{"a.b":"2"}}}',
    ]);
    await expect(importLanguagePack(ok, 'override.cs.i18n.json')).rejects.toThrow('more than one');
  });

  test('foreign vscode file preserved, l10n harvested, nls round-trips', async () => {
    const manifest = {
      ...pack().manifest,
      l10n: './l10n',
      contributes: {
        localizations: [
          {
            languageId: 'sk',
            languageName: 'Slovak',
            localizedLanguageName: 'Slovenčina',
            translations: [
              { id: 'dockflow.dockflow', path: './translations/sk.i18n.json' },
              { id: 'vscode', path: './translations/vscode.i18n.json' },
            ],
          },
        ],
      },
    };
    const archive = zipFiles({
      'extension/package.json': JSON.stringify(manifest),
      'extension/translations/sk.i18n.json': JSON.stringify({
        contents: { 'dockflow/shell': { 'language.title': 'Jazyk' } },
      }),
      'extension/translations/vscode.i18n.json': JSON.stringify({
        contents: { 'vs/workbench': { 'workbench.action.files.save': 'Uložiť' } },
      }),
      'extension/l10n/bundle.l10n.sk.json': JSON.stringify({
        Language: 'Jazyk (l10n)',
        'Unmatched source': { message: 'Nezhodné', comment: 'ctx' },
      }),
      'extension/package.nls.sk.json': JSON.stringify({ displayName: 'Slovenčina' }),
    });
    const imported = await importLanguagePack(archive, 'sk.vsix', {
      sourceCatalogue: { Language: 'language.title' },
    });
    // Dockflow file wins over the harvested l10n entry for the same key.
    expect(imported.messages.sk?.['language.title']).toBe('Jazyk');
    expect(imported.messages.sk?.['Unmatched source']).toBe('Nezhodné');
    expect(imported.foreignMessages?.sk?.vscode?.['workbench.action.files.save']).toBe('Uložiť');
    expect(imported.messages.sk?.['workbench.action.files.save']).toBeUndefined();
    expect(imported.manifestStrings?.sk?.displayName).toBe('Slovenčina');

    const files = await unzipFiles(exportLanguagePack(imported));
    expect(files['extension/package.nls.sk.json']).toContain('Slovenčina');
    expect(files['extension/l10n/bundle.l10n.sk.json']).toContain('language.title');
    expect(JSON.parse(files['extension/package.json'] as string).l10n).toBe('./l10n');
    const reimported = await importLanguagePack(exportLanguagePack(imported), 'sk.vsix');
    expect(reimported.foreignMessages?.sk?.vscode?.['workbench.action.files.save']).toBe('Uložiť');
    expect(reimported.messages.sk?.['language.title']).toBe('Jazyk');
  });

  test('bare bundle.l10n file imports by catalogue match', async () => {
    const blob = new Blob([JSON.stringify({ Language: 'Jazyk' })]);
    const imported = await importLanguagePack(blob, 'bundle.l10n.sk.json', {
      sourceCatalogue: { Language: 'language.title' },
    });
    expect(imported.messages.sk).toEqual({ 'language.title': 'Jazyk' });
  });
});
