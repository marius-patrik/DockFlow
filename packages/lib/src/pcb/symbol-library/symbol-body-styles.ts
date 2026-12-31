import type { SymbolDef } from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

/** Body styles the definition actually draws (always includes 1). */
export function symbolBodyStyles(def: SymbolDef): Array<1 | 2> {
  const hasAlternate =
    def.pins.some((pin) => pin.bodyStyle === 2) || def.graphics.some((g) => g.bodyStyle === 2);
  return hasAlternate ? [1, 2] : [1];
}
