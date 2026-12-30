import { localeDirection } from './locale-direction';

export type LayoutDirection = 'ltr' | 'rtl';

/** ISO 15924 script codes written right-to-left. */
export const RTL_SCRIPTS = new Set([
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
export const RTL_LANGUAGES = new Set([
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

export interface LocaleTextInfo {
  direction?: string;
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
