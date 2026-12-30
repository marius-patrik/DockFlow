import type { ColourTableEntry } from './web-depth';

export function colourTable(
  palette: string[],
  counts: Record<string, number> = {},
): ColourTableEntry[] {
  return [...new Set(palette.map((c) => c.toLowerCase()))].map((colour) => ({
    colour,
    locked: false,
    count: counts[colour] ?? 0,
  }));
}
