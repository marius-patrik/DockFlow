import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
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
    // Same raw key again: the reloader must not fire twice for it.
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

  // Mechanical gate for the whole client: every literal t('…') key
  // without a default (including ternary literals inside t(…) and
  // i18nKey literals) resolves in all shipped locales, so no raw key
  // can ship anywhere. Calls carrying a defaultValue or a string
  // second argument render that default instead of the raw key.
  test('whole-client literal keys resolve in EN/CS/SK', () => {
    const root = path.resolve(import.meta.dir, '../../..');
    const flat = {
      en: flattenTranslations(en as TranslationTree),
      cs: flattenTranslations(cs as TranslationTree),
      sk: flattenTranslations(sk as TranslationTree),
    };
    const keys = new Set([
      ...collectLiteralKeys(path.join(root, 'packages/client/src')),
      ...collectLiteralKeys(path.join(root, 'plugins')),
    ]);
    expect(keys.has('accountSecurity.passkeyElsewhere')).toBe(true);
    expect(keys.has('sheet.calculation.title')).toBe(true);
    expect(keys.has('sheet.view.title')).toBe(true);
    expect(keys.has('music.residencyFolders')).toBe(true);
    expect([...keys].filter((key) => key.startsWith('accountSecurity.')).sort()).toEqual([
      'accountSecurity.changeFailed',
      'accountSecurity.changePassword',
      'accountSecurity.confirmMismatch',
      'accountSecurity.confirmPassword',
      'accountSecurity.confirmRequired',
      'accountSecurity.currentPassword',
      'accountSecurity.currentRequired',
      'accountSecurity.newPassword',
      'accountSecurity.newRequired',
      'accountSecurity.newSameAsCurrent',
      'accountSecurity.newTooShort',
      'accountSecurity.noPassword',
      'accountSecurity.orWithEmail',
      'accountSecurity.passkeyElsewhere',
      'accountSecurity.passkeyFallback',
      'accountSecurity.passkeyFirst',
      'accountSecurity.passkeyInstead',
      'accountSecurity.passkeyUnsupported',
      'accountSecurity.passwordChanged',
      'accountSecurity.passwordDescription',
      'accountSecurity.passwordTitle',
      'accountSecurity.revokeOtherSessions',
      'accountSecurity.revokeOtherSessionsHint',
      'accountSecurity.wrongCurrent',
    ]);
    for (const [lng, entries] of Object.entries(flat)) {
      const unresolved = [...keys].filter(
        (key) =>
          !(key in entries) &&
          !['one', 'few', 'many', 'other'].some((suffix) => `${key}_${suffix}` in entries),
      );
      expect({ lng, unresolved }).toEqual({ lng, unresolved: [] });
    }
  }, 30000);

  // Dynamic key families in the sheet view, CAD surfaces and music
  // residency sections: every value those sections can interpolate
  // into a template key resolves in all shipped locales.
  test('dynamic key families resolve in EN/CS/SK', () => {
    const flat = {
      en: flattenTranslations(en as TranslationTree),
      cs: flattenTranslations(cs as TranslationTree),
      sk: flattenTranslations(sk as TranslationTree),
    };
    const keys = [
      ...['normal', 'pageBreakPreview', 'pageLayout'].map((v) => `sheet.view.mode.${v}`),
      ...['ruler', 'gridlines', 'formulaBar', 'headings', 'navigationPane', 'focusCell'].map(
        (v) => `sheet.view.${v}`,
      ),
      ...['tiled', 'horizontal', 'vertical', 'cascade'].map((v) => `sheet.view.layout.${v}`),
      ...['tangent', 'fixed'].map((v) => `cadSurfaces.orientation_${v}`),
      ...['normal', 'tangent', 'sweep'].map((v) => `cadSurfaces.direction_${v}`),
      ...['natural', 'linear'].map((v) => `cadSurfaces.extension_${v}`),
      ...['granted', 'prompt', 'denied', 'unknown'].map((v) => `music.residencyPermission_${v}`),
      ...[
        'regrant_permission',
        'rescan_folder',
        'pick_folder_again',
        'play_other_copy',
        'remove_copy',
      ].map((v) => `music.residencyRecovery_${v}`),
    ];
    for (const [lng, entries] of Object.entries(flat)) {
      const unresolved = keys.filter((key) => !(key in entries));
      expect({ lng, unresolved }).toEqual({ lng, unresolved: [] });
    }
  });
});

/** End index of the call whose '(' is at `open`, respecting strings. */
function callEnd(source: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  const templateDepths: number[] = [];
  for (let i = open; i < source.length; i += 1) {
    const char = source[i] as string;
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (quote === '`' && char === '$' && source[i + 1] === '{') {
        templateDepths.push(depth);
        quote = null;
        depth += 1;
        i += 1;
      } else if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') quote = char;
    else if (char === '(' || char === '{' || char === '[') depth += 1;
    else if (char === ')' || char === '}' || char === ']') {
      depth -= 1;
      if (depth === 0) return i;
      if (templateDepths.length && depth === templateDepths[templateDepths.length - 1]) {
        templateDepths.pop();
        quote = '`';
      }
    }
  }
  return source.length;
}

/** Literal translation keys used under `dir`, defaults excluded. */
function collectLiteralKeys(dir: string, keys = new Set<string>()): Set<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'i18n') collectLiteralKeys(file, keys);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/\bt\s*\(/g)) {
      const open = (match.index as number) + match[0].length - 1;
      const inner = source.slice(open + 1, callEnd(source, open));
      const hasDefault =
        /defaultValue\s*:/.test(inner) || /^\s*(['"`])(?:(?!\1).)*\1\s*,\s*(['"])/s.test(inner);
      if (hasDefault) continue;
      const direct = inner.match(/^\s*(['"])((?:(?!\1).)*)\1/s) ?? inner.match(/^\s*`([^`$]*)`/s);
      if (direct) {
        keys.add((direct[2] ?? direct[1]) as string);
        continue;
      }
      // Ternary/expression first argument: its key-shaped literals.
      for (const literal of inner.matchAll(/(['"])((?:(?!\1).)*)\1/g)) {
        const key = literal[2] as string;
        if (/^[A-Za-z][\w-]*(\.[\w-]+)+$/.test(key)) keys.add(key);
      }
    }
    for (const match of source.matchAll(/i18nKey\s*=\s*(?:\{\s*)?(['"])((?:(?!\1).)*)\1/g)) {
      keys.add(match[2] as string);
    }
  }
  return keys;
}
