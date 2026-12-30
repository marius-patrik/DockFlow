import type { PlacedSymbol, Schematic } from './schematic';
import { BUILTIN_SYMBOLS, type SymbolDef, symbolUnitCount } from './symbol-library';
import { unitSuffix } from './unit-suffix';

/** Display reference with unit suffix for multi-unit packages (U1A). */
export function displayReference(
  schematic: Schematic,
  placed: PlacedSymbol,
  library: SymbolDef[] = BUILTIN_SYMBOLS,
): string {
  const def =
    schematic.embeddedSymbols.find((entry) => entry.libId === placed.libId) ??
    library.find((entry) => entry.libId === placed.libId);
  if (!def || symbolUnitCount(def) <= 1 || placed.reference.startsWith('#'))
    return placed.reference;
  return `${placed.reference}${unitSuffix(placed.unit ?? 1)}`;
}
