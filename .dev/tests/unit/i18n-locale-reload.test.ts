import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import i18next from 'i18next';
import cs from '../../../packages/client/src/i18n/cs';
import en from '../../../packages/client/src/i18n/en';
import { createLocaleBundleLoader } from '../../../packages/client/src/i18n/locale-bundle-loader';
import { createMissingKeyReloader } from '../../../packages/client/src/i18n/missing-key-reloader';
import sk from '../../../packages/client/src/i18n/sk';
import {
  flattenTranslations,
  type TranslationTree,
} from '../../../packages/client/src/lib/i18n-parity/flatten-translations';

// Regression: `accountSecurity.passkeyElsewhere` rendered raw in the
// sign-in dialog although the key ships in en/cs/sk part-13. The
// dialog is a lazy chunk and the client updates under a long-lived
// HMR session, so its code was newer than the locale bundle registered
// at session start. Locale bundles must re-register on hot update /
// missing key instead of staying one-shot for the session.
describe('i18n locale bundle reload', () => {
  test('reload re-registers a newer bundle so new keys resolve', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({
      resources: {},
      lng: 'en',
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
    });
    // Bundle as registered at session start, before the key existed.
    let shipped: Record<string, unknown> = {
      accountSecurity: { passkeyFirst: 'Sign in with a passkey' },
    };
    const loader = createLocaleBundleLoader(
      { en: async () => ({ default: shipped }) },
      (code, bundle) => i18n.addResourceBundle(code, 'translation', bundle, true, true),
    );
    await loader.load('en');
    await loader.load('en');
    expect(loader.loadedCodes()).toEqual(['en']);
    expect(
      i18n.t('accountSecurity.passkeyElsewhere', { origins: 'https://desktop.example:8443' }),
    ).toBe('accountSecurity.passkeyElsewhere');

    // The updated chunk module now carries the key; reload picks it up.
    shipped = en as Record<string, unknown>;
    await loader.reloadLoaded();
    expect(
      i18n.t('accountSecurity.passkeyElsewhere', { origins: 'https://desktop.example:8443' }),
    ).toBe(
      'Passkey sign-in works at https://desktop.example:8443. Open Dockflow there, or use email here.',
    );
    expect(i18n.t('accountSecurity.passkeyFirst')).toBe('Sign in with a passkey');
  });

  test('missing-key reloader fires once per raw key, never for defaultValue', () => {
    let reloads = 0;
    const handler = createMissingKeyReloader(() => {
      reloads += 1;
    });
    handler(
      ['en'],
      'translation',
      'accountSecurity.passkeyElsewhere',
      'accountSecurity.passkeyElsewhere',
    );
    handler(
      ['en'],
      'translation',
      'accountSecurity.passkeyElsewhere',
      'accountSecurity.passkeyElsewhere',
    );
    handler(['en'], 'translation', 'document.cancel', 'Cancel');
    handler(
      ['cs'],
      'translation',
      'accountSecurity.passkeyUnsupported',
      'accountSecurity.passkeyUnsupported',
    );
    expect(reloads).toBe(2);
  });

  test('passkey diagnostic strings resolve with interpolation in EN/CS/SK', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({
      lng: 'en',
      fallbackLng: 'en',
      resources: {
        en: { translation: en },
        cs: { translation: cs },
        sk: { translation: sk },
      },
      interpolation: { escapeValue: false },
    });
    for (const lng of ['en', 'cs', 'sk']) {
      await i18n.changeLanguage(lng);
      const elsewhere = i18n.t('accountSecurity.passkeyElsewhere', {
        origins: 'https://desktop.example:8443',
      });
      expect(elsewhere).not.toBe('accountSecurity.passkeyElsewhere');
      expect(elsewhere).toContain('https://desktop.example:8443');
      expect(i18n.t('accountSecurity.passkeyUnsupported')).not.toBe(
        'accountSecurity.passkeyUnsupported',
      );
    }
  });

  // Mechanical gate for the auth surface: every literal t('…') key
  // without a defaultValue in the sign-in / account-security dialogs
  // resolves in all shipped locales, so no raw key can ship there.
  test('auth dialog literal keys resolve in EN/CS/SK', () => {
    const root = path.resolve(import.meta.dir, '../../..');
    const files = [
      'packages/client/src/components/AuthControls/part-01.tsx',
      'packages/client/src/components/AuthControls/part-02.tsx',
      'packages/client/src/components/TwoFactorDialog.tsx',
    ];
    const flat = {
      en: flattenTranslations(en as TranslationTree),
      cs: flattenTranslations(cs as TranslationTree),
      sk: flattenTranslations(sk as TranslationTree),
    };
    const keys = new Set<string>();
    for (const file of files) {
      const source = readFileSync(path.join(root, file), 'utf8');
      for (const match of source.matchAll(/\bt\(\s*'([A-Za-z0-9_.-]+)'/g)) {
        const key = match[1] as string;
        const rest = source.slice(match.index, match.index + 220);
        const hasDefault = /defaultValue/.test(rest) || /^\s*t\('[^']+',\s*'/.test(rest);
        if (!hasDefault) keys.add(key);
      }
    }
    expect(keys.has('accountSecurity.passkeyElsewhere')).toBe(true);
    expect(keys.size).toBeGreaterThan(20);
    for (const [lng, entries] of Object.entries(flat)) {
      const unresolved = [...keys].filter(
        (key) =>
          !(key in entries) &&
          !Object.keys(entries).some((flatKey) => flatKey.startsWith(`${key}_`)),
      );
      expect({ lng, unresolved }).toEqual({ lng, unresolved: [] });
    }
  });
});
