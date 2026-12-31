import type { Schematic } from '@dockflow/lib/pcb/schematic/schematic-types';
import { BUILTIN_SYMBOLS, type SymbolDef } from '@dockflow/lib/pcb/symbol-library';

export function symbolDefFor(schematic: Schematic, libId: string): SymbolDef | undefined {
  return (
    schematic.embeddedSymbols.find((def) => def.libId === libId) ??
    BUILTIN_SYMBOLS.find((def) => def.libId === libId)
  );
}
