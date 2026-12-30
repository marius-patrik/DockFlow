import type { PlacedSymbol, Schematic } from './schematic';
import type { PinSwapResult } from './schematic-directives';

export function clearPinSwaps(schematic: Schematic, uuid: string): PinSwapResult {
  const placed = schematic.symbols.find((symbol) => symbol.uuid === uuid);
  if (!placed) return { schematic, swapped: false, message: 'Symbol not found.', pinSwaps: {} };
  const nextPlaced: PlacedSymbol = { ...placed };
  delete nextPlaced.pinSwaps;
  return {
    schematic: {
      ...schematic,
      symbols: schematic.symbols.map((symbol) => (symbol.uuid === uuid ? nextPlaced : symbol)),
    },
    swapped: Boolean(placed.pinSwaps),
    message: placed.pinSwaps
      ? `Cleared pin swaps on ${placed.reference}.`
      : `${placed.reference} has no pin swaps.`,
    pinSwaps: {},
  };
}
