import type { ColourTableEntry } from './web-depth';

/** Edit a colour-table entry; locked entries refuse (Save for Web lock). */
export function editEntryColour(
  table: ColourTableEntry[],
  colour: string,
  next: string,
): { table: ColourTableEntry[]; applied: boolean } {
  const target = table.find((e) => e.colour === colour.toLowerCase());
  if (!target || target.locked) return { table, applied: false };
  const normalized = next.toLowerCase();
  return {
    table: table.map((e) => (e.colour === target.colour ? { ...e, colour: normalized } : e)),
    applied: true,
  };
}
