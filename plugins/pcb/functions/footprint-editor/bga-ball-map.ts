import { bgaRowLetter } from '../symbol-editor';
import type { EditableFootprint } from './footprint-editor-types';

/** BGA ball map: every grid position with populated/depopulated state. */
export function bgaBallMap(
  footprint: EditableFootprint,
  rows: number,
  cols: number,
): Array<{ number: string; populated: boolean }> {
  const present = new Set(footprint.pads.map((pad) => pad.number.toUpperCase()));
  const map: Array<{ number: string; populated: boolean }> = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const number = `${bgaRowLetter(row)}${col + 1}`;
      map.push({ number, populated: present.has(number) });
    }
  }
  return map;
}
