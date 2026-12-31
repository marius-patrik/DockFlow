import type { SymbolDef, SymbolPin } from '@dockflow/lib/pcb/symbol-library/symbol-library-types';

/**
 * Pins of one placed unit/body style. Common pins (unit 0) always show;
 * when the definition has no alternate drawing for the unit, style 1 is
 * used so a stale bodyStyle never hides every pin.
 */
export function symbolPinsFor(def: SymbolDef, unit = 1, bodyStyle: 1 | 2 = 1): SymbolPin[] {
  const inUnit = def.pins.filter((pin) => !pin.unit || pin.unit === unit);
  const styled = inUnit.filter((pin) => (pin.bodyStyle ?? 1) === bodyStyle);
  return styled.length > 0 ? styled : inUnit.filter((pin) => (pin.bodyStyle ?? 1) === 1);
}
