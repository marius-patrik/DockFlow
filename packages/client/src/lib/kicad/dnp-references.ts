import type { Schematic } from './schematic';

/** References not populated in the effective (variant-applied) schematic. */
export function dnpReferences(schematic: Schematic): string[] {
  return schematic.symbols
    .filter((symbol) => symbol.dnp && !symbol.reference.startsWith('#'))
    .map((symbol) => symbol.reference)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
