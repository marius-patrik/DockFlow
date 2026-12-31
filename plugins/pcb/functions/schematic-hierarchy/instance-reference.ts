import type { PlacedSymbol } from '../schematic';

export function instanceReference(symbol: PlacedSymbol, path: string): string {
  return symbol.instanceRefs?.[path] ?? symbol.reference;
}
