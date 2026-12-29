export type TextDirection = 'ltr' | 'rtl';

/** Languages whose script runs right-to-left (UX §19 RTL readiness). */
const RTL_LANGUAGES = new Set(['ar', 'dv', 'fa', 'he', 'ps', 'ur', 'yi']);

/**
 * Chrome text direction: the `general.textDirection` setting wins
 * (`ltr`/`rtl` mirror the chrome on demand); `auto` follows the
 * active locale's script. Junk values behave as `auto`.
 */
export function resolveTextDirection(setting: unknown, language: string): TextDirection {
  if (setting === 'ltr' || setting === 'rtl') return setting;
  const base = language.toLowerCase().split('-')[0] ?? '';
  return RTL_LANGUAGES.has(base) ? 'rtl' : 'ltr';
}
