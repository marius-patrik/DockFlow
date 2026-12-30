import type { ColourTableEntry } from './web-depth';

export function setEntryLocked(
  table: ColourTableEntry[],
  colour: string,
  locked: boolean,
): ColourTableEntry[] {
  return table.map((e) => (e.colour === colour.toLowerCase() ? { ...e, locked } : e));
}
