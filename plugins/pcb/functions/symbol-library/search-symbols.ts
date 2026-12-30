import { BUILTIN_SYMBOLS } from './builtin-symbols';
import type { SymbolDef } from './symbol-library-types';

export function searchSymbols(query: string, library: SymbolDef[] = BUILTIN_SYMBOLS): SymbolDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return library;
  return library.filter((symbol) =>
    [symbol.libId, symbol.name, symbol.description, symbol.keywords]
      .join(' ')
      .toLowerCase()
      .includes(q),
  );
}
