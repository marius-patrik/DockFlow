/**
 * English-leakage audit (UX §19): keys whose locale string is
 * byte-identical to English and reads as prose (multi-word with a
 * real word), as opposed to single-word cognates, units and product
 * names. Callers judge the returned list: every entry is either
 * translated or a deliberate identical (product name, format, unit).
 */
export function findUntranslatedStrings(
  english: Record<string, string>,
  locale: Record<string, string>,
): string[] {
  return Object.keys(english).filter((key) => {
    const value = english[key] ?? '';
    const prose = value.replace(/\{\{[^}]+\}\}/g, '').trim();
    return locale[key] === value && /\s/.test(prose) && /[A-Za-z]{3,}/.test(prose);
  });
}
