/**
 * Pick the UI language for a first run (no explicit `general.language`
 * setting yet) from the browser's ordered language preferences
 * (`navigator.languages`): the first preference whose primary subtag
 * Dockflow ships a locale for wins; English is the fallback.
 */
export const SUPPORTED_LANGUAGES = ['en', 'cs', 'sk'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function resolvePreferredLanguage(
  preferences: readonly string[] | undefined,
): SupportedLanguage {
  for (const preference of preferences ?? []) {
    const primary = preference.trim().toLowerCase().split(/[-_]/)[0];
    const match = SUPPORTED_LANGUAGES.find((code) => code === primary);
    if (match) return match;
  }
  return 'en';
}
