import type { VectorLocale } from './i18n';

export function bcp47(locale: VectorLocale): string {
  return locale === 'en' ? 'en-GB' : locale === 'cs' ? 'cs-CZ' : 'sk-SK';
}
