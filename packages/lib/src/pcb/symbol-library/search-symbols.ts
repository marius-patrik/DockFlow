import { BUILTIN_SYMBOLS } from '@dockflow/lib/pcb/symbol-library/builtin-symbols';
import type { SymbolDef } from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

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
