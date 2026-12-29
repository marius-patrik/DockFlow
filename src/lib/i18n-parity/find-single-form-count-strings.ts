const PLURAL_SUFFIX = /_(one|few|many|other|zero|two)$/;

/**
 * Pluralisation audit (UX §19): `{{count}}` strings with no CLDR
 * plural siblings (`_one/_few/_many/_other`). Label-style strings
 * (`Files ({{count}})`) are correct single-form; prose count strings
 * belong in plural forms so 1 / 2–4 / 5+ each read correctly.
 */
export function findSingleFormCountStrings(flat: Record<string, string>): string[] {
  const pluralBases = new Set(
    Object.keys(flat)
      .filter((key) => PLURAL_SUFFIX.test(key))
      .map((key) => key.replace(PLURAL_SUFFIX, '')),
  );
  return Object.keys(flat).filter(
    (key) =>
      !PLURAL_SUFFIX.test(key) && (flat[key] ?? '').includes('{{count}}') && !pluralBases.has(key),
  );
}
