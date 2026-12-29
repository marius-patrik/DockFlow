/**
 * Layout direction for the chrome (UX §19 RTL readiness).
 *
 * `general.layoutDirection` is `auto` (follow the interface locale),
 * `ltr` or `rtl` (mirrored chrome on demand, e.g. to proof a layout
 * before an RTL locale ships). Junk values fall back to `auto`, and
 * an unknown locale is `ltr` — the shipped EN/CS/SK locales are all
 * left-to-right, so `auto` never mirrors them.
 */
export type LayoutDirection = 'ltr' | 'rtl';

/** BCP-47 primary subtags whose scripts run right-to-left. */
const RTL_LANGUAGES = new Set([
  'ar', // Arabic
  'arc', // Aramaic
  'ckb', // Central Kurdish (Sorani)
  'dv', // Divehi
  'fa', // Persian
  'ha', // Hausa (Ajami)
  'he', // Hebrew
  'iw', // Hebrew (legacy code)
  'ks', // Kashmiri
  'ku', // Kurdish
  'ps', // Pashto
  'sd', // Sindhi
  'ug', // Uyghur
  'ur', // Urdu
  'yi', // Yiddish
]);

export function localeDirection(locale: unknown): LayoutDirection {
  if (typeof locale !== 'string') return 'ltr';
  const primary = locale.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  return RTL_LANGUAGES.has(primary) ? 'rtl' : 'ltr';
}

export function resolveLayoutDirection(setting: unknown, locale: unknown): LayoutDirection {
  if (setting === 'ltr' || setting === 'rtl') return setting;
  return localeDirection(locale);
}
