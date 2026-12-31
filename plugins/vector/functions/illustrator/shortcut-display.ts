import type { VectorLocale } from './i18n';

/** QWERTZ display: Y/Z swap on CS/SK layouts; binding itself unchanged. */
export function shortcutDisplay(shortcut: string, locale: VectorLocale): string {
  if (locale === 'en') return shortcut;
  return shortcut
    .split('+')
    .map((part) => {
      const trimmed = part.trim();
      if (/^y$/i.test(trimmed)) return 'Z';
      if (/^z$/i.test(trimmed)) return 'Y';
      return trimmed;
    })
    .join('+');
}
