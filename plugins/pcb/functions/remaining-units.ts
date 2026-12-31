import type { Schematic } from './schematic';
import { type SymbolDef, symbolUnitCount } from './symbol-library';

/** Units of a package reference not yet placed on the sheet. */
export function remainingUnits(schematic: Schematic, def: SymbolDef, reference: string): number[] {
  const placed = new Set(
    schematic.symbols
      .filter((symbol) => symbol.libId === def.libId && symbol.reference === reference)
      .map((symbol) => symbol.unit ?? 1),
  );
  return Array.from({ length: symbolUnitCount(def) }, (_, index) => index + 1).filter(
    (unit) => !placed.has(unit),
  );
}
