import { LSP_LANGUAGES } from './lsp-client';

/** Registry server id serving a Monaco languageId, or null. */
export function lspServerForLanguage(languageId: string): string | null {
  return LSP_LANGUAGES[languageId] ?? null;
}
