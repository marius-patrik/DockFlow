import { describe, expect, test } from 'bun:test';
import { exportLanguagePack } from '../../../packages/client/src/lib/language-pack/export-language-pack';
import { formatIcuMessage } from '../../../packages/client/src/lib/language-pack/format-icu-message';
import { formatPackMessage } from '../../../packages/client/src/lib/language-pack/format-pack-message';
import { importLanguagePack } from '../../../packages/client/src/lib/language-pack/import-language-pack';
import { installLanguagePack } from '../../../packages/client/src/lib/language-pack/install-language-pack';
import { installedPackLanguages } from '../../../packages/client/src/lib/language-pack/installed-pack-languages';
import type { LanguagePack } from '../../../packages/client/src/lib/language-pack/language-pack-types';
import { loadLanguagePacks } from '../../../packages/client/src/lib/language-pack/load-language-packs';
import { packResourceBundle } from '../../../packages/client/src/lib/language-pack/pack-resource-bundle';
import { parseIcuMessage } from '../../../packages/client/src/lib/language-pack/parse-icu-message';
import { removeLanguagePack } from '../../../packages/client/src/lib/language-pack/remove-language-pack';
import { resolvePackMessage } from '../../../packages/client/src/lib/language-pack/resolve-pack-message';
import { setIcuMissingValue } from '../../../packages/client/src/lib/language-pack/set-icu-missing-value';
import { validateIcuMessage } from '../../../packages/client/src/lib/language-pack/validate-icu-message';
import { validateLanguagePack } from '../../../packages/client/src/lib/language-pack/validate-language-pack';
import { zipFiles } from '../../../packages/client/src/lib/profile-zip';

const csPack: LanguagePack = {
  manifest: {
    name: 'dockflow-language-pack-cs',
    displayName: 'Čeština',
    publisher: 'dockflow',
    version: '1.2.0',
    engines: { vscode: '^1.90.0', dockflow: '>=0.1.0' },
    categories: ['Language Packs'],
    contributes: {
      localizations: [
        {
          languageId: 'cs',
          languageName: 'Czech',
          localizedLanguageName: 'Čeština',
          translations: [{ id: 'dockflow.dockflow', path: './translations/cs.i18n.json' }],
        },
      ],
    },
    dockflow: { localization: { formatVersion: 1, messageFormat: 'vscode' } },
    customUnknownField: { keep: 'me' },
  },
  messages: { cs: { 'language.title': 'Jazyk', 'language.current': 'Aktuální jazyk: {name}' } },
  messageFormat: 'vscode',
  source: 'test',
  installedAt: 1,
  enabled: true,
};

const icuPack: LanguagePack = {
  ...csPack,
  manifest: {
    ...csPack.manifest,
    name: 'dockflow-language-pack-sk-icu',
    contributes: {
      localizations: [
        {
          languageId: 'sk',
          languageName: 'Slovak',
          localizedLanguageName: 'Slovenčina',
          translations: [{ id: 'dockflow.dockflow', path: './translations/dockflow.icu.json' }],
        },
      ],
    },
    dockflow: {
      localization: {
        formatVersion: 1,
        messageFormat: 'icu',
        icuPath: './translations/dockflow.icu.json',
      },
    },
  },
  messages: {
    sk: {
      'music.queue.count':
        '{count, plural, =0 {Fronta je prázdna} one {# skladba vo fronte} few {# skladby vo fronte} other {# skladieb vo fronte}}',
    },
  },
  messageFormat: 'icu',
};

describe('ICU MessageFormat (row 75)', () => {
  test('plural categories, explicit match and # for Slovak', () => {
    const pattern = icuPack.messages.sk?.['music.queue.count'] as string;
    expect(formatIcuMessage(pattern, 'sk', { count: 0 })).toBe('Fronta je prázdna');
    expect(formatIcuMessage(pattern, 'sk', { count: 1 })).toBe('1 skladba vo fronte');
    expect(formatIcuMessage(pattern, 'sk', { count: 3 })).toBe('3 skladby vo fronte');
    expect(formatIcuMessage(pattern, 'sk', { count: 7 })).toBe('7 skladieb vo fronte');
  });

  test('select, nested plural, offset, ordinal, number/date, quoting', () => {
    expect(
      formatIcuMessage(
        '{gender, select, female {She} male {He} other {They}} has {count, plural, offset:1 =0 {no guests} =1 {one guest} other {# guests}}',
        'en',
        { gender: 'female', count: 4 },
      ),
    ).toBe('She has 3 guests');
    expect(
      formatIcuMessage('{place, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}', 'en', {
        place: 3,
      }),
    ).toBe('3rd');
    expect(formatIcuMessage('{price, number, currency:EUR}', 'en', { price: 12.5 })).toContain(
      '12.50',
    );
    expect(formatIcuMessage("'{count}' is ''literal'' for {name}", 'en', { name: 'Ada' })).toBe(
      "{count} is 'literal' for Ada",
    );
    expect(parseIcuMessage('Hello {name}')).toHaveLength(2);
  });

  test('missing value behaviour is configurable', () => {
    expect(() => formatIcuMessage('Hi {name}', 'en', {})).toThrow('missing');
    expect(formatIcuMessage('Hi {name}', 'en', {}, { missingValue: 'keep' })).toBe('Hi {name}');
    expect(formatIcuMessage('Hi {name}', 'en', {}, { missingValue: 'empty' })).toBe('Hi ');
    setIcuMissingValue('keep');
    expect(formatPackMessage([icuPack], 'sk', 'music.queue.count', { count: 2 })).toContain('2');
    setIcuMissingValue('throw');
  });

  test('validation reports syntax and wrong plural categories', () => {
    expect(validateIcuMessage('{n, plural, one {x} other {y}}', 'cs').ok).toBe(true);
    const bad = validateIcuMessage('{n, plural, two {x} other {y}}', 'cs');
    expect(bad.ok).toBe(false);
    expect(bad.arguments).toEqual(['n']);
    expect(validateIcuMessage('{n, plural, one {x}}', 'en').ok).toBe(false);
  });
});

describe('language pack distribution (row 77)', () => {
  test('export -> import round-trips messages and unknown fields', async () => {
    const blob = exportLanguagePack(csPack);
    const imported = await importLanguagePack(blob, 'cs.vsix', { now: 42 });
    expect(imported.messages.cs).toEqual(csPack.messages.cs);
    expect(imported.manifest.customUnknownField).toEqual({ keep: 'me' });
    expect(imported.installedAt).toBe(42);
    const icuImported = await importLanguagePack(exportLanguagePack(icuPack), 'sk.vsix');
    expect(icuImported.messageFormat).toBe('icu');
    expect(icuImported.messages.sk).toEqual(icuPack.messages.sk);
  });

  test('bare i18n.json override imports with its language', async () => {
    const blob = new Blob([
      JSON.stringify({ contents: { 'dockflow/shell': { 'language.title': 'Jazyk' } } }),
    ]);
    const pack = await importLanguagePack(blob, 'override.cs.i18n.json');
    expect(pack.messages.cs?.['language.title']).toBe('Jazyk');
  });

  test('code-bearing and escaping packs are refused', async () => {
    const hostile = zipFiles({
      'extension/package.json': JSON.stringify({
        ...csPack.manifest,
        main: './evil.js',
      }),
      'extension/translations/cs.i18n.json': JSON.stringify({
        contents: { 'dockflow/shell': { 'language.title': 'Jazyk' } },
      }),
    });
    await expect(importLanguagePack(hostile, 'hostile.vsix')).rejects.toThrow('code-free');
    const escaping = zipFiles({
      'extension/package.json': JSON.stringify(csPack.manifest),
      '../evil.json': '{}',
      'extension/translations/cs.i18n.json': JSON.stringify({ contents: {} }),
    });
    await expect(importLanguagePack(escaping, 'escaping.vsix')).rejects.toThrow('escapes');
  });

  test('validation counts coverage and registry layers per key', () => {
    const validation = validateLanguagePack(csPack, ['language.title', 'language.current', 'x.y']);
    expect(validation.ok).toBe(true);
    expect(validation.coverage.cs).toEqual({ translated: 2, total: 3, percent: 67 });

    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    installLanguagePack(csPack, storage);
    installLanguagePack(icuPack, storage);
    const packs = loadLanguagePacks(storage);
    expect(installedPackLanguages(packs)).toEqual([
      { code: 'cs', label: 'Čeština' },
      { code: 'sk', label: 'Slovenčina' },
    ]);
    expect(resolvePackMessage(packs, 'cs-CZ', 'language.title')?.message).toBe('Jazyk');
    expect(formatPackMessage(packs, 'cs', 'language.current', { name: 'Čeština' })).toBe(
      'Aktuální jazyk: Čeština',
    );
    expect(packResourceBundle(csPack, 'cs')).toEqual({
      language: { title: 'Jazyk', current: 'Aktuální jazyk: {{name}}' },
    });
    expect(removeLanguagePack('dockflow.dockflow-language-pack-cs', storage)).toHaveLength(1);
  });
});
