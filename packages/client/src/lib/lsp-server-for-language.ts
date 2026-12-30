import { LSP_LANGUAGES } from '@dockflow/plugin-code/functions/lsp-client';

/** Registry server id serving a Monaco languageId, or null. */
export function lspServerForLanguage(languageId: string): string | null {
  return LSP_LANGUAGES[languageId] ?? null;
}
