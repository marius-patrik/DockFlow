import { bcp47 } from './bcp47';
import type { VectorLocale } from './i18n';

export function formatDate(iso: string, locale: VectorLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(bcp47(locale), { dateStyle: 'medium' }).format(date);
}
