import { fallbackDocumentSymbols } from '@dockflow/plugin-code/functions/editor-symbols/fallback-document-symbols';
import { isLspConnected, lspServerForLanguage } from '@dockflow/plugin-code/functions/lsp-client';
import type * as Monaco from 'monaco-editor';
import { isLspConnected } from '@/lib/is-lsp-connected';
import { lspServerForLanguage } from '@/lib/lsp-server-for-language';
import { fallbackDocumentSymbols } from './fallback-document-symbols';

/**
 * Register the regex-outline fallback as a Monaco document-symbol
 * provider (once per session), so Go to Symbol works for languages
 * whose server is not installed/connected. When the language's LSP
 * server is connected the provider stays silent — the server's real
 * symbols are the only list, never duplicated by the fallback.
 */
let registered = false;

export function registerFallbackDocumentSymbols(monaco: typeof Monaco): void {
  if (registered) return;
  registered = true;
  const kinds: Record<string, Monaco.languages.SymbolKind> = {
    function: monaco.languages.SymbolKind.Function,
    class: monaco.languages.SymbolKind.Class,
    interface: monaco.languages.SymbolKind.Interface,
    type: monaco.languages.SymbolKind.TypeParameter,
    enum: monaco.languages.SymbolKind.Enum,
    const: monaco.languages.SymbolKind.Constant,
    heading: monaco.languages.SymbolKind.String,
    struct: monaco.languages.SymbolKind.Struct,
    trait: monaco.languages.SymbolKind.Interface,
    impl: monaco.languages.SymbolKind.Class,
    method: monaco.languages.SymbolKind.Method,
  };
  monaco.languages.registerDocumentSymbolProvider('*', {
    provideDocumentSymbols(model) {
      const languageId = model.getLanguageId();
      const server = lspServerForLanguage(languageId);
      if (server && isLspConnected(server)) return [];
      return fallbackDocumentSymbols(model.getValue(), languageId).map((symbol) => {
        const range = {
          startLineNumber: symbol.line,
          startColumn: symbol.column,
          endLineNumber: symbol.line,
          endColumn: symbol.column + symbol.name.length,
        };
        return {
          name: symbol.name,
          detail: symbol.detail,
          kind: kinds[symbol.kind] ?? monaco.languages.SymbolKind.Variable,
          tags: [],
          range,
          selectionRange: range,
        };
      });
    },
  });
}
