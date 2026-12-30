import { createSymbol } from './create-symbol';
import { parsePinList } from './parse-pin-list';
import type { EditableSymbol } from './symbol-editor-types';

export function symbolFromPinList(name: string, text: string, library = 'User'): EditableSymbol {
  const parsed = parsePinList(text);
  const symbol = createSymbol({ name, library, pinCount: parsed.length });
  return {
    ...symbol,
    pins: symbol.pins.map((pin, index) => ({
      ...pin,
      number: parsed[index]?.number ?? pin.number,
      name: parsed[index]?.name ?? pin.name,
      electricalType: parsed[index]?.electricalType ?? pin.electricalType,
      nameVisible: true,
    })),
  };
}
