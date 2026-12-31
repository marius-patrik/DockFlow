import type { PlacedSymbol, Schematic } from './schematic';

/** Symbols that belong on the board, one per reference (multi-unit). */
export function boardSymbols(schematic: Schematic): {
  wanted: PlacedSymbol[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const seen = new Map<string, PlacedSymbol>();
  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#') || symbol.onBoard === false) continue;
    if (!symbol.footprint) {
      warnings.push(`${symbol.reference}: no footprint assigned, not placed on board`);
      continue;
    }
    const existing = seen.get(symbol.reference);
    if (existing) {
      if (existing.uuid !== symbol.uuid && (symbol.unit ?? 1) === 1 && (existing.unit ?? 1) === 1)
        warnings.push(`${symbol.reference}: duplicate reference in schematic`);
      continue;
    }
    seen.set(symbol.reference, symbol);
  }
  return { wanted: [...seen.values()], warnings };
}
