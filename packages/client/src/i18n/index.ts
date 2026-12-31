import { applyHtmlDirection } from '@dockflow/lib/layout-direction/apply-html-direction';
import { registerShellHost } from '@dockflow/lib/shell-host/register-shell-host';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { languageFallbackChain, matchPreferredLanguage } from '@/lib/language-pack/fallback-chain';
import { installedPackLanguages } from '@/lib/language-pack/installed-pack-languages';
import { invalidateLanguagePackCache } from '@/lib/language-pack/language-pack-cache';
import { loadLanguagePacks } from '@/lib/language-pack/load-language-packs';
import { packResourceBundle } from '@/lib/language-pack/pack-resource-bundle';
import { renderIcuPackMessage } from '@/lib/language-pack/render-icu-pack-message';
import { createLocaleBundleLoader } from './locale-bundle-loader';
import { createMissingKeyReloader } from './missing-key-reloader';

/**
 * Every locale, English included, loads as an async chunk (perf budget:
 * EN alone was ~352 kB eager in the initial JS). The entry point awaits
 * `i18nReady` before first render, so strings are present exactly as
 * before; language switches go through `ensureLanguage` so the bundle is
 * registered before i18next changes language.
 *
 * Registration is not one-shot forever: the client updates under a
 * long-lived session (HMR) and surfaces like the sign-in dialog are
 * lazy chunks, so component code can be newer than the bundle
 * registered at session start and a new key would render raw. Locale
 * hot updates re-register the bundle, and a missing key reloads the
 * loaded bundles once as recovery; `bindI18nStore: 'added'` repaints
 * mounted components when the refreshed strings land.
 */
const localeBundles = createLocaleBundleLoader(
  {
    en: () => import('./en'),
    cs: () => import('./cs'),
    sk: () => import('./sk'),
  },
  (code, bundle) => {
    i18n.addResourceBundle(code, 'translation', bundle, true, true);
    // Installed packs layer per key over the built-in locale, so a
    // re-registered bundle must not clobber pack overrides.
    applyLanguagePacks();
  },
);

function applyLanguagePacks(): void {
  // Installed language packs layer per key over the built-in locales
  // (plan §4.3); ICU packs render through formatPackMessage instead.
  for (const pack of loadLanguagePacks()) {
    if (!pack.enabled) continue;
    for (const languageId of Object.keys(pack.messages)) {
      const bundle = packResourceBundle(pack, languageId);
      if (Object.keys(bundle).length > 0) {
        i18n.addResourceBundle(languageId, 'translation', bundle, true, true);
      }
    }
  }
}

export async function ensureLanguage(code: string): Promise<void> {
  // Fallback chain (plan §4.3 layer 5): truncation + declared pack
  // fallbacks + English; every built-in step registers alongside so a
  // missing key falls through the chain, not straight to English.
  const chain = languageFallbackChain(code, loadLanguagePacks());
  i18n.options.fallbackLng = chain.filter((step) => step !== code);
  await Promise.all(chain.map((step) => localeBundles.load(step)));
  applyLanguagePacks();
  if (i18n.language !== code) await i18n.changeLanguage(code);
  // A pack installed for the already-active language changes no
  // language event, but its declared direction still applies.
  syncHtmlLang(code);
}

/**
 * Re-layer packs after enable/disable/remove: pack strings were merged
 * into the i18next bundles, so unlayering means re-registering the
 * built-in bundles (which overwrites pack overrides) and dropping
 * pack-only languages outright, then applying the enabled packs again.
 * `changedLanguageIds` names languages of a just-removed pack, which
 * the registry no longer lists.
 */
export async function refreshLanguagePacks(changedLanguageIds: string[] = []): Promise<void> {
  invalidateLanguagePackCache();
  const packLanguageIds = loadLanguagePacks().flatMap((pack) => Object.keys(pack.messages));
  for (const languageId of new Set([...packLanguageIds, ...changedLanguageIds])) {
    if (!['en', 'cs', 'sk'].includes(languageId)) {
      i18n.removeResourceBundle(languageId, 'translation');
    }
  }
  await localeBundles.reloadLoaded();
  applyLanguagePacks();
  if (i18n.language) syncHtmlLang(i18n.language);
}

// First run (plan §4.4): best installed pack or built-in locale for
// the browser's language list, exact id then truncation.
const detectedLanguage =
  typeof navigator !== 'undefined'
    ? matchPreferredLanguage(navigator.languages ?? [], [
        'en',
        'cs',
        'sk',
        ...installedPackLanguages(loadLanguagePacks()).map((entry) => entry.code),
      ])
    : undefined;

// ICU packs render through the ICU formatter (rows 85/86): i18next
// resolves the key (raw pattern registered by packResourceBundle, or
// the fallback string), this renders the pack pattern with the
// call's interpolation values. Non-ICU keys pass through untouched.
i18n.use({
  type: 'postProcessor',
  name: 'dockflow-icu-packs',
  process(value: string, key: string | string[], options: Record<string, unknown>) {
    const single = Array.isArray(key) ? key[0] : key;
    if (!single) return value;
    const values: Record<string, string | number | Date | boolean> = {};
    for (const [name, entry] of Object.entries(options ?? {})) {
      if (
        typeof entry === 'string' ||
        typeof entry === 'number' ||
        typeof entry === 'boolean' ||
        entry instanceof Date
      ) {
        values[name] = entry;
      }
    }
    return renderIcuPackMessage(loadLanguagePacks(), i18n.language, single, values) ?? value;
  },
});

fireAndForget(
  'initialise i18n in index',
  i18n.use(initReactI18next).init({
    resources: {},
    lng: detectedLanguage ?? 'en',
    fallbackLng: 'en',
    postProcess: ['dockflow-icu-packs'],
    // A raw key means the registered bundle predates the calling code;
    // reload the bundles once per key instead of leaving it raw.
    saveMissing: true,
    missingKeyHandler: createMissingKeyReloader(() => {
      fireAndForget(
        'reload locale bundles after missing key',
        Promise.all([localeBundles.load('en'), localeBundles.reloadLoaded()]),
      );
    }),
    react: {
      // Repaint when refreshed bundles register (hot update, missing-key
      // recovery, pack install) without a language change.
      bindI18nStore: 'added',
    },
    interpolation: {
      escapeValue: false,
      // `{{count, number}}` uses i18next's built-in Intl formatter:
      // count stays numeric for CLDR plural selection while digits
      // group in the active locale (UX §19).
    },
  }),
);

/** Resolves once the detected locale + English fallback are registered. */
export const i18nReady: Promise<void> = ensureLanguage(detectedLanguage ?? 'en');

// Dev HMR: a locale part edit hot-swaps the chunk module, but i18next
// keeps the bundle registered at session start until it is
// re-registered here.
import.meta.webpackHot?.accept(['./en', './cs', './sk'], () => {
  fireAndForget('reload locale bundles after HMR', localeBundles.reloadLoaded());
});

// html lang always follows the active locale (UX P0 §8); dir follows
// the serving pack's declared direction, else the locale script,
// until settings apply the user's override (§19).
function syncHtmlLang(language: string): void {
  if (typeof document === 'undefined') return;
  applyHtmlDirection(document.documentElement, language, loadLanguagePacks());
}
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

export default i18n;

// Lib/plugin surfaces read language/translate through the shell host,
// never by importing the client i18n instance (import-boundaries gate).
registerShellHost({
  language: () => i18n.language,
  ensureLanguage,
  translate: (key) => i18n.t(key),
});
