import type { ColourTableEntry } from './web-depth';

export function deleteEntry(table: ColourTableEntry[], colour: string): ColourTableEntry[] {
  return table.filter((e) => e.colour !== colour.toLowerCase() || e.locked);
}
