import { type CadCountNoun, type CadLocale, COUNT_FORMS, INTL_LOCALE } from './accessibility';
import { formatCadNumber } from './format-cad-number';

/** Localised count with correct CS/SK plural category. */
export function formatCadCount(count: number, noun: CadCountNoun, locale: CadLocale): string {
  const category = new Intl.PluralRules(INTL_LOCALE[locale]).select(count);
  const forms = COUNT_FORMS[noun][locale];
  const word = forms[category] ?? forms.other ?? noun;
  return `${formatCadNumber(count, locale, { precision: 0 })} ${word}`;
}
