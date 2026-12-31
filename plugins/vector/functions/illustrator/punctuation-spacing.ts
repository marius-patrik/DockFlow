import type { VectorLocale } from './i18n';

/** CS/SK: non-breaking space before % and units; EN keeps tight %. */
export function punctuationSpacing(text: string, locale: VectorLocale): string {
  if (locale === 'en') return text.replace(/(\d)\s+%/g, '$1%');
  return text.replace(/(\d)\s*%/g, '$1 %').replace(/(\d)\s*(mm|cm|pt|px|kg|g|km|m)\b/g, '$1 $2');
}
