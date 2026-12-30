import type { PlacedSymbol, Schematic } from './schematic';
import type { AssemblyVariant } from './schematic-fields';
import { withSymbolField } from './with-symbol-field';

/** Effective schematic for a variant: overrides applied, base untouched. */
export function applyVariant(schematic: Schematic, variant: AssemblyVariant): Schematic {
  const symbols = schematic.symbols.map((symbol) => {
    const override = variant.overrides[symbol.reference];
    if (!override) return symbol;
    let next: PlacedSymbol = { ...symbol };
    if (override.dnp !== undefined) {
      if (override.dnp) next.dnp = true;
      else delete next.dnp;
    }
    if (override.value !== undefined) next.value = override.value;
    if (override.footprint !== undefined) next.footprint = override.footprint;
    for (const [field, value] of Object.entries(override.fields ?? {})) {
      next = withSymbolField(next, field, value);
    }
    return next;
  });
  return { ...schematic, symbols };
}
