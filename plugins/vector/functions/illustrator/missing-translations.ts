import { type LocalizedTerm, TERM_CATALOGUE, VECTOR_LOCALES, type VectorLocale } from './i18n';

/** Dev-mode report: every catalogue entry missing a CS/SK string. */
export function missingTranslations(
  catalogue: LocalizedTerm[] = TERM_CATALOGUE,
): { id: string; locale: VectorLocale }[] {
  const missing: { id: string; locale: VectorLocale }[] = [];
  for (const term of catalogue) {
    for (const locale of VECTOR_LOCALES) {
      if (!term[locale]?.trim()) missing.push({ id: term.id, locale });
    }
  }
  return missing;
}
