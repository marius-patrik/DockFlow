import { LANGUAGE_SERVERS, type LanguageServerDefinition } from './registry';

export function languageServerById(id: string): LanguageServerDefinition | null {
  return LANGUAGE_SERVERS.find((entry) => entry.id === id) ?? null;
}
