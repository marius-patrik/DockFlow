import type { VectorLocale } from './i18n';

export function fontFallbackChain(family: string, locale: VectorLocale): string[] {
  const chain = [family, 'Inter', 'Noto Sans', 'system-ui', 'sans-serif'];
  if (locale !== 'en') chain.splice(1, 0, 'Noto Sans');
  return [...new Set(chain.filter(Boolean))];
}
