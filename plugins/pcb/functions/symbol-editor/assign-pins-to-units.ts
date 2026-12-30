import type { EditorPin } from './symbol-editor-types';

/** Contiguous pin chunks per unit; unitCount 1 keeps pins common (unit 0). */
export function assignPinsToUnits(pins: EditorPin[], unitCount: number): EditorPin[] {
  if (unitCount <= 1) return pins.map((pin) => ({ ...pin, unit: 0 }));
  const perUnit = Math.ceil(pins.length / unitCount);
  return pins.map((pin, index) => ({ ...pin, unit: Math.floor(index / perUnit) + 1 }));
}
