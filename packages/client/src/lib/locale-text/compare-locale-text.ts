const collators = new Map<string, Intl.Collator>();

/**
 * Locale-aware text ordering (UX §19): one cached Intl.Collator per
 * locale — numeric (`file2` before `file10`), case/diacritics as
 * tie-breakers only, so Czech/Slovak names sort by their own
 * alphabet instead of code points or the browser default locale.
 */
export function compareLocaleText(a: string, b: string, locale: string): number {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
    collators.set(locale, collator);
  }
  return collator.compare(a, b);
}
