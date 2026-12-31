import { bcp47 } from './bcp47';
import type { VectorLocale } from './i18n';

export function languageMetadata(locale: VectorLocale): {
  pdfLang: string;
  svgLang: string;
  dcLanguage: string;
} {
  const tag = bcp47(locale);
  return { pdfLang: tag, svgLang: tag, dcLanguage: tag };
}
