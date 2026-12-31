import type { ColourTableEntry } from './web-depth';

export function addEntry(table: ColourTableEntry[], colour: string): ColourTableEntry[] {
  const normalized = colour.toLowerCase();
  if (table.some((e) => e.colour === normalized) || table.length >= 256) return table;
  return [...table, { colour: normalized, locked: true, count: 0 }];
}
