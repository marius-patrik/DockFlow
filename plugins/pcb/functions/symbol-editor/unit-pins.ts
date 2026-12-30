import type { EditableSymbol, EditorPin } from './symbol-editor-types';

export function unitPins(symbol: EditableSymbol, unit: number, bodyStyle: 1 | 2 = 1): EditorPin[] {
  return symbol.pins.filter(
    (pin) => pin.bodyStyle === bodyStyle && (pin.unit === 0 || pin.unit === unit),
  );
}
