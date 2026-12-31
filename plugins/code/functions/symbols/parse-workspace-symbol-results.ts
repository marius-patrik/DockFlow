import { scanSymbols } from '@dockflow/plugin-code/functions/scan-symbols';

/**
 * Workspace symbols (VS Code `workbench.action.showAllSymbols`):
 * definition lines returned by the server ripgrep search
 * (`files.search`, regex mode) parsed with the shared outline
 * scanner into name/kind/path/line entries. Filename-only hits and
 * lines the scanner does not recognise as definitions are dropped;
 * duplicates collapse.
 */
export interface WorkspaceSymbol {
  name: string;
  kind: string;
  path: string;
  line: number;
}

export interface SymbolSearchHit {
  path: string;
  line: number | null;
  preview: string;
}

/** Regex handed to files.search: lines that can start a definition. */
export const WORKSPACE_SYMBOL_QUERY =
  '^\\s*(export\\s+)?(default\\s+)?(async\\s+)?(function|class|interface|type|enum|const|let|var)\\s+[A-Za-z_$]';

export function parseWorkspaceSymbolResults(
  hits: readonly SymbolSearchHit[],
  cap = 200,
): WorkspaceSymbol[] {
  const symbols: WorkspaceSymbol[] = [];
  const seen = new Set<string>();
  for (const hit of hits) {
    if (symbols.length >= cap) break;
    if (hit.line === null || !hit.path) continue;
    const [symbol] = scanSymbols(hit.preview);
    if (!symbol) continue;
    const key = `${hit.path}:${hit.line}:${symbol.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    symbols.push({ name: symbol.name, kind: symbol.kind, path: hit.path, line: hit.line });
  }
  return symbols;
}
