import type { SymbolPin } from '../symbol-library';
import { type EditorPin, PIN_GRAPHIC_STYLES, type PinGraphicStyle } from './symbol-editor-types';

export const editorPin = (pin: SymbolPin): EditorPin => ({
  ...pin,
  graphicStyle: (PIN_GRAPHIC_STYLES as readonly string[]).includes(pin.graphicStyle ?? '')
    ? (pin.graphicStyle as PinGraphicStyle)
    : 'line',
  unit: pin.unit ?? 0,
  bodyStyle: pin.bodyStyle ?? 1,
  nameSize: 1.27,
  numberSize: 1.27,
  nameVisible: pin.name !== '~' && !pin.hidden,
  numberVisible: true,
  alternates: (pin.alternates ?? []).map((name) => ({
    name,
    electricalType: pin.electricalType,
    graphicStyle: 'line' as const,
  })),
});
