import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { packResourceBundle } from '@/lib/language-pack/format-pack-message';
import { loadLanguagePacks } from '@/lib/language-pack/language-pack-registry';
import { resolvePackDirection } from '@/lib/language-pack/resolve-pack-direction';
import { resolveLayoutDirection } from '@/lib/layout-direction/resolve-layout-direction';

/**
 * Every locale, English included, loads as an async chunk (perf budget:
 * EN alone was ~352 kB eager in the initial JS). The entry point awaits
 * `i18nReady` before first render, so strings are present exactly as
 * before; language switches go through `ensureLanguage` so the bundle is
 * registered before i18next changes language.
 */
const lazyLocales: Record<string, () => Promise<{ default: Record<string, unknown> }>> = {
  en: () => import('./en'),
  cs: () => import('./cs'),
  sk: () => import('./sk'),
};
const loadedLocales = new Set<string>();

async function loadLocale(code: string): Promise<void> {
  const load = lazyLocales[code];
  if (load && !loadedLocales.has(code)) {
    const bundle = await load();
    i18n.addResourceBundle(code, 'translation', bundle.default, true, true);
    loadedLocales.add(code);
  }
}

export async function ensureLanguage(code: string): Promise<void> {
  // English is the fallback locale: always registered alongside.
  await Promise.all([loadLocale('en'), loadLocale(code)]);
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
  if (i18n.language !== code) await i18n.changeLanguage(code);
  // A pack installed for the already-active language changes no
  // language event, but its declared direction still applies.
  syncHtmlLang(code);
}

const detectedLanguage =
  typeof navigator !== 'undefined'
    ? navigator.languages
        ?.map((language) => language.slice(0, 2).toLowerCase())
        .find((language) => ['en', 'cs', 'sk'].includes(language))
    : undefined;

fireAndForget(
  'initialise i18n in index',
  i18n.use(initReactI18next).init({
    resources: {},
    lng: detectedLanguage ?? 'en',
    fallbackLng: 'en',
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

// html lang always follows the active locale (UX P0 §8); dir follows
// the serving pack's declared direction, else the locale script,
// until settings apply the user's override (§19).
function syncHtmlLang(language: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  if (!document.documentElement.dataset.layoutDirectionOverride) {
    document.documentElement.dir = resolveLayoutDirection(
      'auto',
      language,
      resolvePackDirection(loadLanguagePacks(), language),
    );
  }
}
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

export default i18n;
