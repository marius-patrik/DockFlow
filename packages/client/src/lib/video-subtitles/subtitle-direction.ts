import { normalizeLanguage } from './normalize-language';
import { RTL_LANGUAGES } from './part-01';

export function subtitleDirection(language: string | null | undefined): 'rtl' | 'ltr' {
  const normalized = normalizeLanguage(language);
  return normalized && RTL_LANGUAGES.has(normalized) ? 'rtl' : 'ltr';
}
