import { LANGUAGE_NAMES } from './editor-status';

export function languageDisplayName(language: string): string {
  return LANGUAGE_NAMES[language] ?? language;
}
