import type { SymbolDef } from './symbol-library-types';

/** Number of units in the package (1 for ordinary symbols). */
export function symbolUnitCount(def: SymbolDef): number {
  return Math.max(
    1,
    ...def.pins.map((pin) => pin.unit ?? 0),
    ...def.graphics.map((g) => g.unit ?? 0),
  );
}
