/**
 * Layout direction for the chrome (UX §19 RTL readiness, language-pack
 * plan §3/§8.4).
 *
 * Precedence, most specific first:
 * 1. `general.layoutDirection` when set to `ltr`/`rtl` (the user's
 *    explicit override; `auto` and junk values fall through).
 * 2. The active language pack's declared
 *    `dockflow.localization.direction` (a pack knows its own script
 *    better than the platform does — e.g. a transliterated pack).
 * 3. The locale itself, derived from its BCP-47 id: an explicit script
 *    subtag decides (`az-Arab` mirrors, `ar-Latn` does not), then the
 *    maximised script for right-to-left scripts (covers `dv`, whose
 *    platform textInfo reports ltr), then the primary-subtag table
 *    below (covers `prs`, whose platform textInfo also reports ltr),
 *    then `Intl.Locale` textInfo where the platform provides it.
 */

export type LayoutDirection = 'ltr' | 'rtl';

/** ISO 15924 script codes written right-to-left. */
const RTL_SCRIPTS = new Set([
  'Adlm', // Adlam
  'Arab', // Arabic
  'Armi', // Imperial Aramaic
  'Chrs', // Chorasmian
  'Elym', // Elymaic
  'Hatr', // Hatran
  'Hebr', // Hebrew
  'Hung', // Old Hungarian
  'Mand', // Mandaic
  'Mani', // Manichaean
  'Mend', // Mende Kikakui
  'Merc', // Meroitic Cursive
  'Narb', // Old North Arabian
  'Nkoo', // Nko
  'Orkh', // Old Turkic
  'Ougr', // Old Uyghur
  'Phli', // Inscriptional Pahlavi
  'Phlp', // Psalter Pahlavi
  'Phnx', // Phoenician
  'Prti', // Inscriptional Parthian
  'Rohg', // Hanifi Rohingya
  'Samr', // Samaritan
  'Sarb', // Old South Arabian
  'Sogd', // Sogdian
  'Syrc', // Syriac
  'Thaa', // Thaana
]);

/** BCP-47 primary subtags whose default scripts run right-to-left. */
const RTL_LANGUAGES = new Set([
  'ar', // Arabic
  'arc', // Aramaic
  'ckb', // Central Kurdish (Sorani)
  'dv', // Divehi
  'fa', // Persian
  'he', // Hebrew
  'iw', // Hebrew (legacy code)
  'ks', // Kashmiri
  'pnb', // Western Punjabi (Shahmukhi)
  'prs', // Dari
  'ps', // Pashto
  'rhg', // Rohingya
  'sd', // Sindhi
  'syr', // Syriac
  'ug', // Uyghur
  'ur', // Urdu
  'yi', // Yiddish
]);

interface LocaleTextInfo {
  direction?: string;
}

/** `Intl.Locale` textInfo, whichever spelling the platform ships. */
function textInfoDirection(locale: Intl.Locale): LayoutDirection | null {
  const candidate = locale as Intl.Locale & {
    getTextInfo?: () => LocaleTextInfo;
    textInfo?: LocaleTextInfo;
  };
  const direction = candidate.getTextInfo?.().direction ?? candidate.textInfo?.direction;
  return direction === 'ltr' || direction === 'rtl' ? direction : null;
}

export function localeDirection(locale: unknown): LayoutDirection {
  if (typeof locale !== 'string' || !locale.trim()) return 'ltr';
  const tag = locale.trim().replace(/_/g, '-');
  try {
    const parsed = new Intl.Locale(tag);
    // An explicit script subtag is the author stating the script:
    // it decides in both directions.
    if (parsed.script) return RTL_SCRIPTS.has(parsed.script) ? 'rtl' : 'ltr';
    const maximisedScript = parsed.maximize().script;
    if (maximisedScript && RTL_SCRIPTS.has(maximisedScript)) return 'rtl';
    if (RTL_LANGUAGES.has(parsed.language.toLowerCase())) return 'rtl';
    return textInfoDirection(parsed) ?? 'ltr';
  } catch {
    const primary = tag.toLowerCase().split('-')[0] ?? '';
    return RTL_LANGUAGES.has(primary) ? 'rtl' : 'ltr';
  }
}

export function resolveLayoutDirection(
  setting: unknown,
  locale: unknown,
  packDirection?: unknown,
): LayoutDirection {
  if (setting === 'ltr' || setting === 'rtl') return setting;
  if (packDirection === 'ltr' || packDirection === 'rtl') return packDirection;
  return localeDirection(locale);
}
