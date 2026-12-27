/**
 * Declarative language-server registry (docs/plans/lsp.md). Entries are
 * data: adding a server is a registry row plus a command resolver, never
 * a new code path through the host. Slice 1 ships TypeScript; tier-1
 * breadth is slice 3.
 */
export interface LanguageServerDefinition {
  id: string;
  label: string;
  /** LSP languageIds this server serves. */
  languages: string[];
  /** Workspace files that mark a root for this server. */
  rootMarkers: string[];
  /** Diagnostics arrive by pull (textDocument/diagnostic), push, or both. */
  diagnostics: 'push' | 'pull' | 'both';
}

export const LANGUAGE_SERVERS: LanguageServerDefinition[] = [
  {
    id: 'typescript',
    label: 'TypeScript',
    languages: ['typescript', 'typescriptreact', 'javascript', 'javascriptreact'],
    rootMarkers: ['tsconfig.json', 'jsconfig.json', 'package.json'],
    diagnostics: 'both',
  },
];

export function languageServerById(id: string): LanguageServerDefinition | null {
  return LANGUAGE_SERVERS.find((entry) => entry.id === id) ?? null;
}

export function languageServerForLanguage(languageId: string): LanguageServerDefinition | null {
  return LANGUAGE_SERVERS.find((entry) => entry.languages.includes(languageId)) ?? null;
}
