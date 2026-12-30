import { dictationLanguages } from './dictation-languages';

/**
 * First-run dictation language for anyone: the first preferred
 * language (app locale, then browser languages) that dictation
 * supports — exact tag first, then primary subtag — else English.
 */
export function defaultDictationLanguage(preferred: readonly string[]): string {
  const supported = dictationLanguages().map((language) => language.code);
  for (const tag of preferred) {
    const exact = supported.find((code) => code.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const primary = tag.toLowerCase().split('-')[0];
    const byPrimary = supported.find((code) => code.toLowerCase().split('-')[0] === primary);
    if (byPrimary) return byPrimary;
  }
  return 'en-GB';
}
