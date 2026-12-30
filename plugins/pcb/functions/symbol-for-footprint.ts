import type { FootprintInstance } from './board';
import type { PlacedSymbol, Schematic } from './schematic';

export function symbolForFootprint(
  schematic: Schematic,
  footprint: FootprintInstance,
): PlacedSymbol | undefined {
  return (
    schematic.symbols.find((s) => footprint.symbolPath === `/${s.uuid}`) ??
    schematic.symbols.find((s) => s.reference === footprint.reference)
  );
}
