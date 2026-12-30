import { TERM_CATALOGUE, type VectorLocale } from './i18n';

/** User content is never auto-translated; only catalogue ids localise. */
export function localizeName(name: string, locale: VectorLocale): string {
  const term = TERM_CATALOGUE.find((entry) => entry.id === name);
  return term ? term[locale] || term.en : name;
}
