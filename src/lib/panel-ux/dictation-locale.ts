/**
 * Speech-recognition locale for the active UI language (UX §20,
 * TODO row 63): a language that already carries a region passes
 * through; the shipped bare languages map to their home region.
 */
export function dictationLocale(language: string): string {
  if (language.includes('-')) return language;
  const regions: Record<string, string> = { cs: 'cs-CZ', sk: 'sk-SK', en: 'en-GB' };
  return regions[language] ?? language;
}
