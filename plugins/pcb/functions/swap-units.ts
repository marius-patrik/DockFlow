import type { PlacedSymbol, Schematic } from './schematic';
import { unitSuffix } from './unit-suffix';

/**
 * Swap the unit assignment of two placed units. Both must be units of
 * the same package (same library symbol + reference); positions, fields
 * and body styles stay with the placement, only the unit changes.
 */
export function swapUnits(
  schematic: Schematic,
  uuidA: string,
  uuidB: string,
): { schematic: Schematic; swapped: boolean; message: string } {
  const a = schematic.symbols.find((symbol) => symbol.uuid === uuidA);
  const b = schematic.symbols.find((symbol) => symbol.uuid === uuidB);
  if (!a || !b) return { schematic, swapped: false, message: 'Select two placed units to swap.' };
  if (a.libId !== b.libId || a.reference !== b.reference)
    return {
      schematic,
      swapped: false,
      message: `${a.reference} and ${b.reference} are not units of one package.`,
    };
  if ((a.unit ?? 1) === (b.unit ?? 1))
    return { schematic, swapped: false, message: 'Both placements are the same unit.' };
  const withUnit = (symbol: PlacedSymbol, unit: number): PlacedSymbol => {
    const { unit: _old, ...rest } = symbol;
    return unit > 1 ? { ...rest, unit } : rest;
  };
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) =>
        symbol.uuid === uuidA
          ? withUnit(symbol, b.unit ?? 1)
          : symbol.uuid === uuidB
            ? withUnit(symbol, a.unit ?? 1)
            : symbol,
      ),
    },
    swapped: true,
    message: `Swapped ${a.reference}${unitSuffix(a.unit ?? 1)} and ${b.reference}${unitSuffix(b.unit ?? 1)}.`,
  };
}
