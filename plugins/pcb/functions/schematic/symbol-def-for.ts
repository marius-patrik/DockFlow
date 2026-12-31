import { BUILTIN_SYMBOLS, type SymbolDef } from '../symbol-library';
import type { Schematic } from './schematic-types';

export function symbolDefFor(schematic: Schematic, libId: string): SymbolDef | undefined {
  return (
    schematic.embeddedSymbols.find((def) => def.libId === libId) ??
    BUILTIN_SYMBOLS.find((def) => def.libId === libId)
  );
}
