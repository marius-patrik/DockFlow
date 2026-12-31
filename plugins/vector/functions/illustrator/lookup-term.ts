import { TERM_CATALOGUE, type TermLookup, type VectorLocale } from './i18n';

export function lookupTerm(id: string, locale: VectorLocale): TermLookup {
  const term = TERM_CATALOGUE.find((entry) => entry.id === id);
  if (!term) return { id, text: id, locale, fellBack: true };
  const text = term[locale];
  return { id, text: text || term.en, locale, fellBack: !text };
}
