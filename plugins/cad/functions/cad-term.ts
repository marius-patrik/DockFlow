import { CAD_TERMINOLOGY, type CadLocale } from './accessibility';

export function cadTerm(id: string, locale: CadLocale): string {
  return CAD_TERMINOLOGY.find((term) => term.id === id)?.label[locale] ?? id;
}
