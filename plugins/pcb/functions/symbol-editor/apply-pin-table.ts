import type { PinElectricalType } from '../symbol-library';
import { editorPin } from './editor-pin';
import { snapGrid } from './snap-grid';
import {
  type EditableSymbol,
  type EditorPin,
  PIN_ELECTRICAL_TYPES,
  PIN_GRAPHIC_STYLES,
  type PinGraphicStyle,
} from './symbol-editor-types';

/**
 * Apply an edited pin table. Rows match by number (position/geometry kept
 * unless columns carry values); unknown numbers create pins; rows removed
 * from the table delete their pins. Header row is optional.
 */
export function applyPinTable(symbol: EditableSymbol, tsv: string): EditableSymbol {
  const lines = tsv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rows = lines.filter((line) => !line.toLowerCase().startsWith('number'));
  const byNumber = new Map(symbol.pins.map((pin) => [pin.number, pin]));
  const pins: EditorPin[] = rows.map((line, index) => {
    const cells = line.split(/[\t,;]/).map((cell) => cell.trim());
    const [number = String(index + 1), name = '~', type, style, unit, x, y, angle, length] = cells;
    const existing = byNumber.get(number);
    const fallback = editorPin({
      number,
      name,
      x: -7.62,
      y: snapGrid(-2.54 * index),
      angle: 180,
      length: 2.54,
      electricalType: 'passive',
    });
    const base = existing ?? fallback;
    const num = (value: string | undefined, fallbackValue: number) => {
      const parsed = Number(value);
      return value !== undefined && value !== '' && Number.isFinite(parsed)
        ? parsed
        : fallbackValue;
    };
    return {
      ...base,
      number,
      name: name || '~',
      electricalType: (PIN_ELECTRICAL_TYPES as string[]).includes(type ?? '')
        ? (type as PinElectricalType)
        : base.electricalType,
      graphicStyle: (PIN_GRAPHIC_STYLES as readonly string[]).includes(style ?? '')
        ? (style as PinGraphicStyle)
        : base.graphicStyle,
      unit: Math.max(0, Math.floor(num(unit, base.unit))),
      x: num(x, base.x),
      y: num(y, base.y),
      angle: num(angle, base.angle),
      length: num(length, base.length),
    };
  });
  return { ...symbol, pins };
}
