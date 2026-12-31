import type {
  SymbolDef,
  SymbolGraphic,
} from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

/** Graphics of one placed unit/body style, same fallback as pins. */
export function symbolGraphicsFor(def: SymbolDef, unit = 1, bodyStyle: 1 | 2 = 1): SymbolGraphic[] {
  const inUnit = def.graphics.filter((graphic) => !graphic.unit || graphic.unit === unit);
  const styled = inUnit.filter((graphic) => (graphic.bodyStyle ?? 1) === bodyStyle);
  return styled.length > 0 ? styled : inUnit.filter((graphic) => (graphic.bodyStyle ?? 1) === 1);
}
