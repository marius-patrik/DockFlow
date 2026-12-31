import { LANGUAGE_SERVERS, type LanguageServerDefinition } from './registry';

/** Every server serving a language, best priority first. */
export function languageServersForLanguage(languageId: string): LanguageServerDefinition[] {
  return LANGUAGE_SERVERS.filter((entry) => entry.languages.includes(languageId)).sort(
    (a, b) => a.priority - b.priority,
  );
}
