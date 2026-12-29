import { normalizeRegion } from './normalize-region';

/**
 * Account locale (anyone programme): the interface language
 * (`general.language`) combined with the account region
 * (`general.region`) into the BCP 47 tag every `Intl` formatter
 * uses — `en` + `GB` formats dates and numbers as `en-GB` while the
 * interface strings stay English. A blank region falls back to the
 * region of the browser's first matching language preference, then
 * to the bare language. Unknown region values are ignored so a typo
 * in Preferences never breaks formatting.
 */
export function resolveAccountLocale(
  language: unknown,
  region: unknown,
  browserLocales: readonly string[] = [],
): string {
  const lang =
    typeof language === 'string' && /^[a-z]{2,3}$/i.test(language.trim())
      ? language.trim().toLowerCase()
      : 'en';
  const explicit = normalizeRegion(region);
  if (explicit) return `${lang}-${explicit}`;
  for (const preference of browserLocales) {
    const parts = preference.trim().split(/[-_]/);
    if (parts[0]?.toLowerCase() !== lang) continue;
    const browserRegion = normalizeRegion(parts[1]);
    if (browserRegion) return `${lang}-${browserRegion}`;
  }
  return lang;
}
