import type { Schematic } from './schematic';
import type { AssemblyVariant } from './schematic-fields';

/** Overrides naming references the schematic does not have (typo guard). */
export function variantUnknownReferences(schematic: Schematic, variant: AssemblyVariant): string[] {
  const known = new Set(schematic.symbols.map((symbol) => symbol.reference));
  return Object.keys(variant.overrides).filter((reference) => !known.has(reference));
}
