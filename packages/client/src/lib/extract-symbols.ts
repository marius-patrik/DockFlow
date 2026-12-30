import { type FileSymbol, SYMBOL_PATTERNS } from '@dockflow/lib/github-repo-home';

/** Top-level-ish declarations in a file, for symbol navigation. */
export function extractSymbols(text: string, maxSymbols = 300): FileSymbol[] {
  const symbols: FileSymbol[] = [];
  const seen = new Set<string>();
  const lines = text.split('\n');
  for (let index = 0; index < lines.length && symbols.length < maxSymbols; index += 1) {
    for (const { kind, pattern } of SYMBOL_PATTERNS) {
      const match = pattern.exec(lines[index] ?? '');
      if (!match) continue;
      const key = `${match[1]}:${index + 1}`;
      if (!seen.has(key)) {
        seen.add(key);
        symbols.push({ name: match[1] ?? '', kind, line: index + 1 });
      }
      break;
    }
  }
  return symbols;
}
