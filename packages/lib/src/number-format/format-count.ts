/**
 * Localised count (UX phase 20, §19): grouping follows the app
 * locale ("1,234,567" en, "1 234 567" cs/sk) instead of the
 * browser locale that bare `toLocaleString()` uses. Fractional
 * counts round to whole units; non-finite input renders an em
 * dash rather than "NaN" inside a sentence.
 */
export function formatCount(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}
