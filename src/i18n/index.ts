import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { resolvePreferredLanguage } from '../lib/resolve-preferred-language';

/**
 * Every locale, English included, loads as an async chunk (perf budget:
 * EN alone was ~352 kB eager in the initial JS). The entry point awaits
 * `i18nReady` before first render, so strings are present exactly as
 * before; language switches go through `ensureLanguage` so the bundle is
 * registered before i18next changes language.
 *
 * Recovered 2026-12-28 (PR #145): this file previously carried the whole
 * English tree inline plus orphan section tails fused after the export
 * by land-batch union merges, and did not parse. The English tree now
 * lives in ./en (recovered, parity with cs/sk); never union-merge the
 * locale files.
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
  if (i18n.language !== code) await i18n.changeLanguage(code);
}

// First run (no explicit `general.language` setting yet) follows the
// browser's language preferences; applySettings overrides this the
// moment a stored/explicit choice exists.
const preferredLanguage = resolvePreferredLanguage(
  typeof navigator !== 'undefined' ? navigator.languages : undefined,
);

void i18n.use(initReactI18next).init({
  resources: {},
  lng: preferredLanguage,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

/** Resolves once the preferred locale + English fallback are registered. */
export const i18nReady: Promise<void> = ensureLanguage(preferredLanguage);

// html lang always follows the active locale (UX P0 §8).
const syncHtmlLang = (language: string) => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
};
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

export default i18n;
