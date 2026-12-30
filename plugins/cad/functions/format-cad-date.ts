import { type CadLocale, INTL_LOCALE } from './accessibility';

export function formatCadDate(iso: string, locale: CadLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
