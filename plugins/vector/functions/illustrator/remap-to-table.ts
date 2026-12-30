import { colorToRgba01 } from './color-to-rgba01';
import type { ColourTableEntry } from './web-depth';

/** Remap document colours to the nearest table entry (locked included). */
export function remapToTable(colours: string[], table: ColourTableEntry[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const colour of colours) {
    const source = colorToRgba01(colour);
    let best = table[0]?.colour ?? colour.toLowerCase();
    let bestDistance = Infinity;
    for (const entry of table) {
      const candidate = colorToRgba01(entry.colour);
      const distance =
        (source.r - candidate.r) ** 2 +
        (source.g - candidate.g) ** 2 +
        (source.b - candidate.b) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = entry.colour;
      }
    }
    mapping[colour.toLowerCase()] = best;
  }
  return mapping;
}
