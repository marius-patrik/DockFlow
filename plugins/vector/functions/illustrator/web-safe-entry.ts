import { colorToRgba01 } from './color-to-rgba01';
import { editEntryColour } from './edit-entry-colour';
import { rgba01ToHex } from './rgba01-to-hex';
import type { ColourTableEntry } from './web-depth';

/** Snap an entry to the web-safe cube (multiples of 51), lock-respecting. */
export function webSafeEntry(
  table: ColourTableEntry[],
  colour: string,
): { table: ColourTableEntry[]; applied: boolean } {
  const { r, g, b } = colorToRgba01(colour);
  const snapChannel = (v: number) => Math.round((v * 255) / 51) * 51;
  const snapped = rgba01ToHex({
    r: snapChannel(r) / 255,
    g: snapChannel(g) / 255,
    b: snapChannel(b) / 255,
    a: 1,
  });
  return editEntryColour(table, colour, snapped);
}
