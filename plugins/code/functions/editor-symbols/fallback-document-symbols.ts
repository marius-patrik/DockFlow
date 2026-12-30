import { scanSymbols } from '@dockflow/plugin-code/functions/scan-symbols';

/**
 * Fallback document symbols for Go to Symbol (Ctrl+Shift+O) when no
 * language server is connected. Monaco's built-in workers already
 * answer for TypeScript/JavaScript/JSON/CSS/HTML, and a connected LSP
 * server answers with real symbols — this fallback covers the rest
 * (Python, Rust, Go, shell, Markdown, …) from the same regex outline
 * the sidebar and omnibar use, so quick-outline is never empty just
 * because a server is missing.
 */
export interface FallbackDocumentSymbol {
  name: string;
  kind: string;
  line: number;
  /** 1-based column of the symbol name on its line. */
  column: number;
  detail: string;
}

const BUILT_IN_PROVIDER_LANGUAGES = new Set([
  'typescript',
  'typescriptreact',
  'javascript',
  'javascriptreact',
  'json',
  'jsonc',
  'css',
  'scss',
  'less',
  'html',
]);

export function fallbackDocumentSymbols(
  content: string,
  languageId: string,
): FallbackDocumentSymbol[] {
  if (BUILT_IN_PROVIDER_LANGUAGES.has(languageId)) return [];
  const lines = content.split('\n');
  return scanSymbols(content).map((symbol) => {
    const text = lines[symbol.line - 1] ?? '';
    const at = text.indexOf(symbol.name);
    return {
      name: symbol.name,
      kind: symbol.kind,
      line: symbol.line,
      column: at >= 0 ? at + 1 : 1,
      detail: symbol.kind,
    };
  });
}
